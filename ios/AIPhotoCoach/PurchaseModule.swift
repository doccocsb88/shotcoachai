import Foundation
import StoreKit
import UIKit
import React

@objc(PurchaseModule)
final class PurchaseModule: RCTEventEmitter {
  private let productIdPrefix = "co.q7labs.shotcoachai."
  private let purchaseUpdatedEvent = "ShotCoachPurchaseUpdated"
  private let defaultProductIds = [
    "co.q7labs.shotcoachai.yearly1",
    "co.q7labs.shotcoachai.monthly2",
    "co.q7labs.shotcoachai.weekly2"
  ]

  private var hasListeners = false
  private var updatesTask: Task<Void, Never>?

  override init() {
    super.init()
    startTransactionObserver()
  }

  deinit {
    updatesTask?.cancel()
  }

  override static func requiresMainQueueSetup() -> Bool {
    false
  }

  override func supportedEvents() -> [String]! {
    [purchaseUpdatedEvent]
  }

  override func startObserving() {
    hasListeners = true
  }

  override func stopObserving() {
    hasListeners = false
  }

  override func invalidate() {
    updatesTask?.cancel()
    updatesTask = nil
    hasListeners = false
    super.invalidate()
  }

  private func isOwnProduct(_ productId: String) -> Bool {
    productId.hasPrefix(productIdPrefix) || defaultProductIds.contains(productId)
  }

  private func startTransactionObserver() {
    updatesTask?.cancel()
    updatesTask = Task.detached(priority: .background) { [weak self] in
      for await result in Transaction.unfinished {
        if Task.isCancelled { break }
        guard let self else { break }
        switch result {
        case .verified(let transaction):
          if self.isOwnProduct(transaction.productID) {
            await transaction.finish()
            if transaction.revocationDate == nil && !transaction.isUpgraded {
              await self.emitTransactionUpdate(transaction)
            }
          }
        case .unverified(let transaction, let error):
          NSLog(
            "[ShotCoach][PurchaseModule] Unverified unfinished transaction product=%@ error=%@",
            transaction.productID,
            String(describing: error)
          )
        }
      }

      for await result in Transaction.updates {
        if Task.isCancelled { break }
        guard let self else { break }
        switch result {
        case .verified(let transaction):
          await transaction.finish()
          if self.isOwnProduct(transaction.productID) {
            await self.emitTransactionUpdate(transaction)
          }
        case .unverified(let transaction, let error):
          NSLog(
            "[ShotCoach][PurchaseModule] Unverified Transaction.updates product=%@ error=%@",
            transaction.productID,
            String(describing: error)
          )
        }
      }
    }
  }

  private func emitTransactionUpdate(_ transaction: Transaction) async {
    guard hasListeners else { return }

    var entitlements = (try? await currentEntitlementPayloads()) ?? []
    let txPayload = makeTransactionPayload(transaction)

    guard hasListeners else { return }

    if transaction.revocationDate != nil {
      sendEvent(
        withName: purchaseUpdatedEvent,
        body: [
          "status": "revoked",
          "billingCode": "REVOKED",
          "transaction": txPayload,
          "activeEntitlements": entitlements
        ]
      )
    } else if !transaction.isUpgraded {
      let txId = String(transaction.id)
      if !entitlements.contains(where: { ($0["id"] as? String) == txId }) {
        entitlements.append(txPayload)
      }
      let status = (transaction.id == transaction.originalID) ? "purchased" : "renewed"
      sendEvent(
        withName: purchaseUpdatedEvent,
        body: [
          "status": status,
          "billingCode": "OK",
          "acknowledged": true,
          "transaction": txPayload,
          "activeEntitlements": entitlements
        ]
      )
    }
  }

  @objc(getProducts:resolver:rejecter:)
  func getProducts(
    _ requestedProductIds: [String]?,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    var seen = Set<String>()
    let parsedIds = (requestedProductIds ?? []).compactMap { raw -> String? in
      let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
      guard !trimmed.isEmpty, seen.insert(trimmed).inserted else {
        return nil
      }
      return trimmed
    }
    let targetIds = parsedIds.isEmpty ? defaultProductIds : parsedIds

    Task {
      do {
        let products = try await Product.products(for: targetIds)
        let sortedProducts = products.sorted { lhs, rhs in
          targetIds.firstIndex(of: lhs.id) ?? .max < targetIds.firstIndex(of: rhs.id) ?? .max
        }
        var payloads: [[String: Any]] = []
        for product in sortedProducts {
          payloads.append(await makeProductPayload(product))
        }
        resolve(payloads)
      } catch {
        reject("purchase_products_failed", error.localizedDescription, error)
      }
    }
  }

  @objc(purchase:resolver:rejecter:)
  func purchase(
    _ productId: String,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    Task {
      do {
        let products = try await Product.products(for: [productId])
        guard let product = products.first else {
          resolve(["status": "unknown"])
          return
        }

        let result = try await product.purchase()
        switch result {
        case .success(let verification):
          let transaction = try checkVerified(verification)
          let payload = makeTransactionPayload(transaction)
          await transaction.finish()
          var entitlements = try await currentEntitlementPayloads()
          let txId = String(transaction.id)
          if transaction.revocationDate == nil &&
            !transaction.isUpgraded &&
            !entitlements.contains(where: { ($0["id"] as? String) == txId }) {
            entitlements.append(payload)
          }
          resolve([
            "status": "purchased",
            "billingCode": "OK",
            "acknowledged": true,
            "transaction": payload,
            "activeEntitlements": entitlements
          ])
        case .userCancelled:
          let entitlements = (try? await currentEntitlementPayloads()) ?? []
          // Only the same product means "You're currently subscribed to this"; a cancelled upgrade is a real cancel.
          if entitlements.contains(where: { ($0["productId"] as? String) == productId }) {
            resolve([
              "status": "already_owned",
              "billingCode": "ITEM_ALREADY_OWNED",
              "activeEntitlements": entitlements
            ])
          } else {
            resolve([
              "status": "cancelled",
              "billingCode": "USER_CANCELED"
            ])
          }
        case .pending:
          resolve([
            "status": "pending",
            "billingCode": "PENDING",
            "acknowledged": false
          ])
        @unknown default:
          resolve([
            "status": "unknown",
            "billingCode": "UNKNOWN"
          ])
        }
      } catch {
        reject("purchase_failed", error.localizedDescription, error)
      }
    }
  }

  @objc(restore:rejecter:)
  func restore(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    Task {
      do {
        try await AppStore.sync()
        resolve([
          "status": "restored",
          "activeEntitlements": try await currentEntitlementPayloads()
        ])
      } catch {
        reject("purchase_restore_failed", error.localizedDescription, error)
      }
    }
  }

  @objc(verify:rejecter:)
  func verify(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    Task {
      do {
        let entitlements = try await currentEntitlementPayloads()
        resolve([
          "isPremium": !entitlements.isEmpty,
          "activeEntitlements": entitlements
        ])
      } catch {
        reject("purchase_verify_failed", error.localizedDescription, error)
      }
    }
  }

  @objc(manageSubscriptions:rejecter:)
  func manageSubscriptions(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    Task { @MainActor in
      guard let url = URL(string: "https://apps.apple.com/account/subscriptions") else {
        reject("purchase_manage_unavailable", "Subscriptions URL is invalid.", nil)
        return
      }

      UIApplication.shared.open(url, options: [:]) { success in
        if success {
          resolve(["status": "opened"])
        } else {
          reject("purchase_manage_unavailable", "Could not open subscriptions management.", nil)
        }
      }
    }
  }

  private func currentEntitlementPayloads() async throws -> [[String: Any]] {
    for await result in Transaction.unfinished {
      switch result {
      case .verified(let transaction):
        if isOwnProduct(transaction.productID) {
          await transaction.finish()
        }
      case .unverified(let transaction, let error):
        NSLog(
          "[ShotCoach][PurchaseModule] Unverified unfinished transaction product=%@ error=%@",
          transaction.productID,
          String(describing: error)
        )
      }
    }

    var entitlements: [[String: Any]] = []

    for await result in Transaction.currentEntitlements {
      switch result {
      case .verified(let transaction):
        guard isOwnProduct(transaction.productID) else {
          continue
        }
        guard transaction.revocationDate == nil else {
          continue
        }
        guard !transaction.isUpgraded else {
          continue
        }
        entitlements.append(makeTransactionPayload(transaction))
      case .unverified(let transaction, let error):
        NSLog(
          "[ShotCoach][PurchaseModule] Unverified entitlement product=%@ error=%@",
          transaction.productID,
          String(describing: error)
        )
        continue
      }
    }

    return entitlements
  }

  private func makeProductPayload(_ product: Product) async -> [String: Any] {
    let isSubscription = product.type == .autoRenewable || product.subscription != nil
    let introOffer = product.subscription?.introductoryOffer
    let isEligibleForIntro = await product.subscription?.isEligibleForIntroOffer ?? false
    let hasFreeTrial = isEligibleForIntro && introOffer?.paymentMode == .freeTrial
    let trialDays = hasFreeTrial ? periodDays(introOffer?.period) : 0

    var payload: [String: Any] = [
      "id": product.id,
      "displayName": product.displayName,
      "description": product.description,
      "displayPrice": product.displayPrice,
      "priceAmount": NSDecimalNumber(decimal: product.price).doubleValue,
      "currencyCode": product.priceFormatStyle.currencyCode,
      "type": String(describing: product.type),
      "store": "app_store",
      "productType": isSubscription ? "subs" : "inapp",
      "hasFreeTrial": hasFreeTrial,
      "trialDays": trialDays
    ]

    if let subPeriod = product.subscription?.subscriptionPeriod {
      payload["billingPeriod"] = isoPeriod(subPeriod)
    }

    return payload
  }

  private func periodDays(_ period: Product.SubscriptionPeriod?) -> Int {
    guard let period else { return 0 }
    switch period.unit {
    case .day:
      return period.value
    case .week:
      return period.value * 7
    case .month:
      return period.value * 30
    case .year:
      return period.value * 365
    @unknown default:
      return 0
    }
  }

  private func isoPeriod(_ period: Product.SubscriptionPeriod) -> String {
    switch period.unit {
    case .day:
      return "P\(period.value)D"
    case .week:
      return "P\(period.value)W"
    case .month:
      return "P\(period.value)M"
    case .year:
      return "P\(period.value)Y"
    @unknown default:
      return ""
    }
  }

  private func makeTransactionPayload(_ transaction: Transaction) -> [String: Any] {
    var payload: [String: Any] = [
      "id": String(transaction.id),
      "originalId": String(transaction.originalID),
      "productId": transaction.productID,
      "purchaseDate": iso8601(transaction.purchaseDate),
      "ownershipType": String(describing: transaction.ownershipType),
      "store": "app_store",
      "acknowledged": true,
      "purchaseState": "purchased"
    ]

    if #available(iOS 16.0, *) {
      payload["environment"] = String(describing: transaction.environment)
    } else {
      payload["environment"] = "unknown"
    }

    if let expirationDate = transaction.expirationDate {
      payload["expirationDate"] = iso8601(expirationDate)
    }
    if let revocationDate = transaction.revocationDate {
      payload["revocationDate"] = iso8601(revocationDate)
    }

    return payload
  }

  private func iso8601(_ date: Date) -> String {
    ISO8601DateFormatter().string(from: date)
  }

  private func checkVerified<T>(_ result: VerificationResult<T>) throws -> T {
    switch result {
    case .verified(let safe):
      return safe
    case .unverified:
      throw NSError(
        domain: "PurchaseModule",
        code: 1,
        userInfo: [NSLocalizedDescriptionKey: "StoreKit transaction could not be verified."]
      )
    }
  }
}
