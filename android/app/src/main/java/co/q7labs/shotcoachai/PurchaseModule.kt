package co.q7labs.shotcoachai

import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.Looper
import com.android.billingclient.api.AcknowledgePurchaseParams
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.PurchasesUpdatedListener
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.ConcurrentHashMap

class PurchaseModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext), PurchasesUpdatedListener {

  companion object {
    private const val PRODUCT_ID_PREFIX = "co.q7labs.shotcoachai."
    private val SUBS_PRODUCT_IDS = listOf(
      "co.q7labs.shotcoachai.yearly1",
      "co.q7labs.shotcoachai.monthly2",
      "co.q7labs.shotcoachai.weekly2"
    )
    private val INAPP_PRODUCT_IDS = listOf(
      "co.q7labs.shotcoachai.lifetime1"
    )
    private val ALL_PRODUCT_IDS = listOf(
      "co.q7labs.shotcoachai.yearly1",
      "co.q7labs.shotcoachai.monthly2",
      "co.q7labs.shotcoachai.weekly2"
    )
    private const val PURCHASE_UPDATED_EVENT = "ShotCoachPurchaseUpdated"
    private const val MAX_CONNECT_RETRIES = 3
    private const val MAX_QUERY_RETRIES = 3
    private val RETRY_DELAYS_MS = longArrayOf(500L, 1200L, 2500L)
    private const val RESPONSE_CODE_SERVICE_TIMEOUT = -3
  }

  private fun isInAppProductId(productId: String): Boolean =
    productId.lowercase(Locale.US).contains("lifetime")

  private data class CachedProduct(
    val productDetails: ProductDetails,
    val productType: String,
    val selectedOffer: ProductDetails.SubscriptionOfferDetails?
  )

  private data class ConnectionCallback(
    val onReady: () -> Unit,
    val onError: (code: String, message: String) -> Unit
  )

  private val mainHandler = Handler(Looper.getMainLooper())
  @Volatile private var isInvalidated = false
  @Volatile private var billingClientInitialized = false

  private val connectionLock = Any()
  private var isConnecting = false
  private var connectAttempt = 0
  private val pendingConnectionCallbacks = mutableListOf<ConnectionCallback>()

  private val purchaseLock = Any()
  private var pendingPurchasePromise: Promise? = null
  private var pendingPurchaseProductId: String? = null

  private val productCache = ConcurrentHashMap<String, CachedProduct>()

  private val billingClient: BillingClient by lazy {
    billingClientInitialized = true
    BillingClient.newBuilder(reactContext.applicationContext)
      .setListener(this)
      .enablePendingPurchases(
        PendingPurchasesParams.newBuilder()
          .enableOneTimeProducts()
          .build()
      )
      .enableAutoServiceReconnection()
      .build()
  }

  override fun getName(): String = "PurchaseModule"

  @ReactMethod
  fun addListener(eventName: String) {
    // Required by React Native NativeEventEmitter
  }

  @ReactMethod
  fun removeListeners(count: Int) {
    // Required by React Native NativeEventEmitter
  }

  override fun invalidate() {
    super.invalidate()
    isInvalidated = true
    mainHandler.removeCallbacksAndMessages(null)
    synchronized(connectionLock) {
      isConnecting = false
      pendingConnectionCallbacks.clear()
    }
    if (billingClientInitialized) {
      try {
        billingClient.endConnection()
      } catch (_: Exception) {
      }
    }
  }

  @ReactMethod
  fun getProducts(requestedProductIds: ReadableArray?, promise: Promise) {
    val parsedIds = mutableListOf<String>()
    if (requestedProductIds != null) {
      for (i in 0 until requestedProductIds.size()) {
        val raw = requestedProductIds.getString(i)?.trim().orEmpty()
        if (raw.isNotEmpty() && !parsedIds.contains(raw)) {
          parsedIds.add(raw)
        }
      }
    }
    val targetIds = if (parsedIds.isEmpty()) ALL_PRODUCT_IDS else parsedIds
    val subsIds = targetIds.filterNot(::isInAppProductId)
    val inappIds = targetIds.filter(::isInAppProductId)

    ensureConnected(
      onReady = {
        queryAllProducts(subsIds, inappIds) { subsResult, subsDetails, inappResult, inappDetails ->
          val mergedById = linkedMapOf<String, WritableMap>()

          if (subsResult.responseCode == BillingClient.BillingResponseCode.OK) {
            for (details in subsDetails) {
              val selectedOffer = selectBestOffer(details)
              productCache[details.productId] = CachedProduct(
                productDetails = details,
                productType = BillingClient.ProductType.SUBS,
                selectedOffer = selectedOffer
              )
              makeSubscriptionProductMap(details, selectedOffer)?.let {
                mergedById[details.productId] = it
              }
            }
          }

          if (inappResult.responseCode == BillingClient.BillingResponseCode.OK) {
            for (details in inappDetails) {
              productCache[details.productId] = CachedProduct(
                productDetails = details,
                productType = BillingClient.ProductType.INAPP,
                selectedOffer = null
              )
              makeInAppProductMap(details)?.let {
                mergedById[details.productId] = it
              }
            }
          }

          // Fallback to cached products for any target ID that failed transiently this session.
          for (id in targetIds) {
            if (mergedById.containsKey(id)) continue
            val cached = productCache[id] ?: continue
            val cachedMap = if (cached.productType == BillingClient.ProductType.SUBS) {
              makeSubscriptionProductMap(cached.productDetails, cached.selectedOffer)
            } else {
              makeInAppProductMap(cached.productDetails)
            }
            if (cachedMap != null) {
              mergedById[id] = cachedMap
            }
          }

          if (mergedById.isEmpty()) {
            if (subsIds.isNotEmpty() && subsResult.responseCode != BillingClient.BillingResponseCode.OK) {
              promise.reject(
                "billing_query_subs:${billingCodeName(subsResult.responseCode)}",
                subsResult.debugMessage.ifBlank { "Failed to query Play Store subscriptions." }
              )
              return@queryAllProducts
            }
            if (inappIds.isNotEmpty() && inappResult.responseCode != BillingClient.BillingResponseCode.OK) {
              promise.reject(
                "billing_query_inapp:${billingCodeName(inappResult.responseCode)}",
                inappResult.debugMessage.ifBlank { "Failed to query Play Store in-app products." }
              )
              return@queryAllProducts
            }
          }

          val sorted = mergedById.values.sortedBy { map ->
            val id = map.getString("id") ?: ""
            val idx = targetIds.indexOf(id)
            if (idx >= 0) idx else Int.MAX_VALUE
          }

          val array = Arguments.createArray()
          sorted.forEach { array.pushMap(it) }
          promise.resolve(array)
        }
      },
      onError = { code, message ->
        promise.reject("billing_connect:$code", message)
      }
    )
  }

  @ReactMethod
  fun purchase(productId: String, promise: Promise) {
    synchronized(purchaseLock) {
      if (pendingPurchasePromise != null) {
        promise.reject("billing_launch:PURCHASE_IN_PROGRESS", "Another purchase is already in progress.")
        return
      }
    }

    ensureConnected(
      onReady = {
        val cached = productCache[productId]
        if (cached != null) {
          launchBillingForCachedProduct(productId, cached, promise)
          return@ensureConnected
        }

        querySingleProduct(productId) { queryResult, fetched ->
          if (fetched != null) {
            launchBillingForCachedProduct(productId, fetched, promise)
          } else if (queryResult != null && queryResult.responseCode != BillingClient.BillingResponseCode.OK) {
            val stage = if (isInAppProductId(productId)) "query_inapp" else "query_subs"
            promise.reject(
              "billing_$stage:${billingCodeName(queryResult.responseCode)}",
              queryResult.debugMessage.ifBlank { "Could not load product $productId." }
            )
          } else {
            promise.reject("billing_launch:ITEM_UNAVAILABLE", "Product $productId is unavailable in Play Store.")
          }
        }
      },
      onError = { code, message ->
        promise.reject("billing_connect:$code", message)
      }
    )
  }

  @ReactMethod
  fun restore(promise: Promise) {
    ensureConnected(
      onReady = {
        queryAllActiveEntitlements { entitlements, queryErrorStage, queryErrorCode, queryErrorMsg ->
          if (queryErrorStage != null && queryErrorCode != null) {
            promise.reject(
              "billing_restore:$queryErrorCode",
              queryErrorMsg ?: "Failed to restore Google Play purchases."
            )
            return@queryAllActiveEntitlements
          }

          val payload = Arguments.createMap().apply {
            putString("status", "restored")
            putString("billingCode", "OK")
            putArray("activeEntitlements", entitlements)
          }
          promise.resolve(payload)
        }
      },
      onError = { code, message ->
        promise.reject("billing_connect:$code", message)
      }
    )
  }

  @ReactMethod
  fun verify(promise: Promise) {
    ensureConnected(
      onReady = {
        queryAllActiveEntitlements { entitlements, queryErrorStage, queryErrorCode, queryErrorMsg ->
          if (queryErrorStage != null && queryErrorCode != null) {
            promise.reject(
              "billing_verify:$queryErrorCode",
              queryErrorMsg ?: "Failed to verify Google Play purchases."
            )
            return@queryAllActiveEntitlements
          }

          val payload = Arguments.createMap().apply {
            putBoolean("isPremium", entitlements.size() > 0)
            putString("billingCode", "OK")
            putArray("activeEntitlements", entitlements)
          }
          promise.resolve(payload)
        }
      },
      onError = { code, message ->
        promise.reject("billing_connect:$code", message)
      }
    )
  }

  @ReactMethod
  fun manageSubscriptions(promise: Promise) {
    try {
      val uri = Uri.parse("https://play.google.com/store/account/subscriptions?package=${reactContext.packageName}")
      val intent = Intent(Intent.ACTION_VIEW, uri).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactContext.startActivity(intent)
      val result = Arguments.createMap().apply {
        putString("status", "opened")
      }
      promise.resolve(result)
    } catch (e: Exception) {
      promise.reject("billing_manage:UNAVAILABLE", e.message ?: "Could not open Google Play subscriptions.", e)
    }
  }

  private fun launchBillingForCachedProduct(
    productId: String,
    cached: CachedProduct,
    promise: Promise
  ) {
    val activity = reactContext.currentActivity
    if (activity == null || activity.isFinishing || activity.isDestroyed) {
      promise.reject("billing_launch:NO_ACTIVITY", "Current activity is unavailable for billing flow.")
      return
    }

    val productDetailsParamsBuilder = BillingFlowParams.ProductDetailsParams.newBuilder()
      .setProductDetails(cached.productDetails)

    if (cached.productType == BillingClient.ProductType.SUBS) {
      val offerToken = cached.selectedOffer?.offerToken
      if (offerToken.isNullOrBlank()) {
        promise.reject("billing_launch:OFFER_UNAVAILABLE", "No valid subscription offer token for $productId.")
        return
      }
      productDetailsParamsBuilder.setOfferToken(offerToken)
    }

    val flowParams = BillingFlowParams.newBuilder()
      .setProductDetailsParamsList(listOf(productDetailsParamsBuilder.build()))
      .build()

    synchronized(purchaseLock) {
      if (pendingPurchasePromise != null) {
        promise.reject("billing_launch:PURCHASE_IN_PROGRESS", "Another purchase is already in progress.")
        return
      }
      pendingPurchasePromise = promise
      pendingPurchaseProductId = productId
    }

    UiThreadUtil.runOnUiThread {
      val launchResult = billingClient.launchBillingFlow(activity, flowParams)
      if (launchResult.responseCode != BillingClient.BillingResponseCode.OK) {
        val takenPromise = takePendingPurchasePromise()
        val codeName = billingCodeName(launchResult.responseCode)
        if (launchResult.responseCode == BillingClient.BillingResponseCode.USER_CANCELED) {
          takenPromise?.resolve(
            Arguments.createMap().apply {
              putString("status", "cancelled")
              putString("billingCode", codeName)
            }
          )
        } else {
          takenPromise?.reject(
            "billing_launch:$codeName",
            launchResult.debugMessage.ifBlank { "Unable to launch Google Play billing sheet." }
          )
        }
      }
    }
  }

  override fun onPurchasesUpdated(billingResult: BillingResult, purchases: MutableList<Purchase>?) {
    val (promise, expectedProductId) = takePendingPurchaseState()
    val codeName = billingCodeName(billingResult.responseCode)

    when (billingResult.responseCode) {
      BillingClient.BillingResponseCode.OK -> {
        val targetPurchase = findRelevantPurchase(purchases, expectedProductId)
        if (targetPurchase == null) {
          promise?.resolve(
            Arguments.createMap().apply {
              putString("status", "unknown")
              putString("billingCode", codeName)
            }
          )
          return
        }

        when (targetPurchase.purchaseState) {
          Purchase.PurchaseState.PENDING -> {
            val payload = Arguments.createMap().apply {
              putString("status", "pending")
              putString("billingCode", codeName)
              putBoolean("acknowledged", false)
              putMap("transaction", makeTransactionMap(targetPurchase, acknowledgedOverride = false))
            }
            if (promise != null) {
              promise.resolve(payload)
            } else {
              emitPurchaseUpdated(payload)
            }
          }

          Purchase.PurchaseState.PURCHASED -> {
            acknowledgeIfNeeded(targetPurchase) { ackOk, ackCode ->
              queryAllActiveEntitlements { entitlements, _, _, _ ->
                val payload = Arguments.createMap().apply {
                  putString("status", "purchased")
                  putString("billingCode", codeName)
                  putBoolean("acknowledged", ackOk)
                  if (ackCode != null) {
                    putString("ackBillingCode", ackCode)
                  }
                  putMap("transaction", makeTransactionMap(targetPurchase, acknowledgedOverride = ackOk))
                  putArray("activeEntitlements", entitlements)
                }
                if (promise != null) {
                  promise.resolve(payload)
                } else {
                  emitPurchaseUpdated(payload)
                }
              }
            }
          }

          else -> {
            promise?.resolve(
              Arguments.createMap().apply {
                putString("status", "unknown")
                putString("billingCode", codeName)
              }
            )
          }
        }
      }

      BillingClient.BillingResponseCode.USER_CANCELED -> {
        promise?.resolve(
          Arguments.createMap().apply {
            putString("status", "cancelled")
            putString("billingCode", codeName)
          }
        )
      }

      BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED -> {
        queryAllActiveEntitlements { entitlements, _, _, _ ->
          val payload = Arguments.createMap().apply {
            putString("status", "already_owned")
            putString("billingCode", codeName)
            putArray("activeEntitlements", entitlements)
          }
          promise?.resolve(payload)
        }
      }

      else -> {
        promise?.reject(
          "billing_purchase:$codeName",
          billingResult.debugMessage.ifBlank { "Google Play purchase failed ($codeName)." }
        )
      }
    }
  }

  private fun emitPurchaseUpdated(payload: WritableMap) {
    if (!reactContext.hasActiveReactInstance()) return
    try {
      reactContext
        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit(PURCHASE_UPDATED_EVENT, payload)
    } catch (_: Exception) {
    }
  }

  private fun takePendingPurchasePromise(): Promise? {
    synchronized(purchaseLock) {
      val promise = pendingPurchasePromise
      pendingPurchasePromise = null
      pendingPurchaseProductId = null
      return promise
    }
  }

  private fun takePendingPurchaseState(): Pair<Promise?, String?> {
    synchronized(purchaseLock) {
      val pair = Pair(pendingPurchasePromise, pendingPurchaseProductId)
      pendingPurchasePromise = null
      pendingPurchaseProductId = null
      return pair
    }
  }

  private fun isRetryableBillingCode(code: Int): Boolean {
    return when (code) {
      BillingClient.BillingResponseCode.SERVICE_DISCONNECTED,
      BillingClient.BillingResponseCode.SERVICE_UNAVAILABLE,
      BillingClient.BillingResponseCode.NETWORK_ERROR,
      BillingClient.BillingResponseCode.ERROR,
      RESPONSE_CODE_SERVICE_TIMEOUT -> true
      else -> false
    }
  }

  private fun ensureConnected(
    onReady: () -> Unit,
    onError: (code: String, message: String) -> Unit
  ) {
    if (isInvalidated) {
      onError("SERVICE_DISCONNECTED", "Billing module has been invalidated.")
      return
    }

    if (billingClient.isReady && billingClient.connectionState == BillingClient.ConnectionState.CONNECTED) {
      onReady()
      return
    }

    val shouldStartConnection: Boolean
    synchronized(connectionLock) {
      if (isInvalidated) {
        onError("SERVICE_DISCONNECTED", "Billing module has been invalidated.")
        return
      }
      if (billingClient.isReady && billingClient.connectionState == BillingClient.ConnectionState.CONNECTED) {
        onReady()
        return
      }
      pendingConnectionCallbacks.add(ConnectionCallback(onReady, onError))
      shouldStartConnection = !isConnecting
      if (shouldStartConnection) {
        isConnecting = true
        connectAttempt = 0
      }
    }

    if (!shouldStartConnection) return
    startConnectionWithRetry(0)
  }

  private fun startConnectionWithRetry(attempt: Int) {
    if (isInvalidated) {
      synchronized(connectionLock) {
        isConnecting = false
        pendingConnectionCallbacks.clear()
      }
      return
    }

    synchronized(connectionLock) {
      connectAttempt = attempt
    }

    UiThreadUtil.runOnUiThread {
      if (isInvalidated) {
        synchronized(connectionLock) {
          isConnecting = false
          pendingConnectionCallbacks.clear()
        }
        return@runOnUiThread
      }

      billingClient.startConnection(object : BillingClientStateListener {
        override fun onBillingSetupFinished(billingResult: BillingResult) {
          if (isInvalidated) {
            synchronized(connectionLock) {
              isConnecting = false
              pendingConnectionCallbacks.clear()
            }
            return
          }

          if (billingResult.responseCode == BillingClient.BillingResponseCode.OK) {
            val callbacks: List<ConnectionCallback>
            synchronized(connectionLock) {
              isConnecting = false
              connectAttempt = 0
              callbacks = pendingConnectionCallbacks.toList()
              pendingConnectionCallbacks.clear()
            }
            callbacks.forEach { it.onReady() }
            return
          }

          if (isRetryableBillingCode(billingResult.responseCode) && attempt < MAX_CONNECT_RETRIES) {
            val delayMs = RETRY_DELAYS_MS.getOrElse(attempt) { RETRY_DELAYS_MS.last() }
            mainHandler.postDelayed({
              if (!isInvalidated) {
                startConnectionWithRetry(attempt + 1)
              }
            }, delayMs)
            return
          }

          val callbacks: List<ConnectionCallback>
          synchronized(connectionLock) {
            isConnecting = false
            connectAttempt = 0
            callbacks = pendingConnectionCallbacks.toList()
            pendingConnectionCallbacks.clear()
          }
          val codeName = billingCodeName(billingResult.responseCode)
          val msg = billingResult.debugMessage.ifBlank { "Google Play Billing setup failed ($codeName)." }
          callbacks.forEach { it.onError(codeName, msg) }
        }

        override fun onBillingServiceDisconnected() {
          val nextAttempt: Int?
          var failedCallbacks: List<ConnectionCallback> = emptyList()
          synchronized(connectionLock) {
            if (!isInvalidated && pendingConnectionCallbacks.isNotEmpty() && connectAttempt < MAX_CONNECT_RETRIES) {
              isConnecting = true
              nextAttempt = connectAttempt + 1
              connectAttempt = nextAttempt
            } else {
              isConnecting = false
              connectAttempt = 0
              nextAttempt = null
              if (!isInvalidated && pendingConnectionCallbacks.isNotEmpty()) {
                failedCallbacks = pendingConnectionCallbacks.toList()
                pendingConnectionCallbacks.clear()
              } else {
                pendingConnectionCallbacks.clear()
              }
            }
          }
          if (nextAttempt != null) {
            val delayMs = RETRY_DELAYS_MS.getOrElse(nextAttempt - 1) { RETRY_DELAYS_MS.last() }
            mainHandler.postDelayed({
              if (!isInvalidated) {
                startConnectionWithRetry(nextAttempt)
              }
            }, delayMs)
          } else {
            failedCallbacks.forEach {
              it.onError("SERVICE_DISCONNECTED", "Google Play Billing service disconnected.")
            }
          }
        }
      })
    }
  }

  private fun queryAllProducts(
    subsIds: List<String>,
    inappIds: List<String>,
    onDone: (
      subsResult: BillingResult,
      subsDetails: List<ProductDetails>,
      inappResult: BillingResult,
      inappDetails: List<ProductDetails>
    ) -> Unit
  ) {
    val resultLock = Any()
    var subsResultHolder: BillingResult? = null
    var subsDetailsHolder: List<ProductDetails> = emptyList()
    var inappResultHolder: BillingResult? = null
    var inappDetailsHolder: List<ProductDetails> = emptyList()

    fun tryFinish() {
      val readySubsResult: BillingResult?
      val readyInappResult: BillingResult?
      val readySubsDetails: List<ProductDetails>
      val readyInappDetails: List<ProductDetails>
      synchronized(resultLock) {
        readySubsResult = subsResultHolder
        readyInappResult = inappResultHolder
        readySubsDetails = subsDetailsHolder
        readyInappDetails = inappDetailsHolder
      }
      if (readySubsResult != null && readyInappResult != null) {
        onDone(readySubsResult, readySubsDetails, readyInappResult, readyInappDetails)
      }
    }

    queryProductListWithRetry(subsIds, BillingClient.ProductType.SUBS) { subsResult, subsList ->
      synchronized(resultLock) {
        subsResultHolder = subsResult
        subsDetailsHolder = subsList
      }
      tryFinish()
    }

    queryProductListWithRetry(inappIds, BillingClient.ProductType.INAPP) { inappResult, inappList ->
      synchronized(resultLock) {
        inappResultHolder = inappResult
        inappDetailsHolder = inappList
      }
      tryFinish()
    }
  }

  private fun queryProductListWithRetry(
    productIds: List<String>,
    productType: String,
    attempt: Int = 0,
    onDone: (BillingResult, List<ProductDetails>) -> Unit
  ) {
    if (productIds.isEmpty()) {
      onDone(BillingResult.newBuilder().setResponseCode(BillingClient.BillingResponseCode.OK).build(), emptyList())
      return
    }
    if (isInvalidated) {
      onDone(
        BillingResult.newBuilder().setResponseCode(BillingClient.BillingResponseCode.SERVICE_DISCONNECTED).build(),
        emptyList()
      )
      return
    }

    queryProductList(productIds, productType) { billingResult, detailsList ->
      if (
        billingResult.responseCode != BillingClient.BillingResponseCode.OK &&
        isRetryableBillingCode(billingResult.responseCode) &&
        attempt < MAX_QUERY_RETRIES &&
        !isInvalidated
      ) {
        val delayMs = RETRY_DELAYS_MS.getOrElse(attempt) { RETRY_DELAYS_MS.last() }
        mainHandler.postDelayed({
          if (isInvalidated) {
            onDone(billingResult, detailsList)
            return@postDelayed
          }
          ensureConnected(
            onReady = {
              queryProductListWithRetry(productIds, productType, attempt + 1, onDone)
            },
            onError = { _, _ ->
              onDone(billingResult, emptyList())
            }
          )
        }, delayMs)
        return@queryProductList
      }
      onDone(billingResult, detailsList)
    }
  }

  private fun querySingleProduct(
    productId: String,
    onDone: (BillingResult?, CachedProduct?) -> Unit
  ) {
    val primaryType = if (isInAppProductId(productId)) {
      BillingClient.ProductType.INAPP
    } else {
      BillingClient.ProductType.SUBS
    }
    val fallbackType = if (primaryType == BillingClient.ProductType.INAPP) {
      BillingClient.ProductType.SUBS
    } else {
      BillingClient.ProductType.INAPP
    }

    queryProductList(listOf(productId), primaryType) { result, detailsList ->
      val details = detailsList.firstOrNull { it.productId == productId }
      if (details != null) {
        val cached = CachedProduct(
          productDetails = details,
          productType = primaryType,
          selectedOffer = if (primaryType == BillingClient.ProductType.SUBS) selectBestOffer(details) else null
        )
        productCache[productId] = cached
        onDone(result, cached)
        return@queryProductList
      }

      queryProductList(listOf(productId), fallbackType) { fallbackResult, fallbackList ->
        val fallbackDetails = fallbackList.firstOrNull { it.productId == productId }
        if (fallbackDetails == null) {
          onDone(if (result.responseCode != BillingClient.BillingResponseCode.OK) result else fallbackResult, null)
          return@queryProductList
        }
        val cached = CachedProduct(
          productDetails = fallbackDetails,
          productType = fallbackType,
          selectedOffer = if (fallbackType == BillingClient.ProductType.SUBS) selectBestOffer(fallbackDetails) else null
        )
        productCache[productId] = cached
        onDone(fallbackResult, cached)
      }
    }
  }

  private fun queryProductList(
    productIds: List<String>,
    productType: String,
    onDone: (BillingResult, List<ProductDetails>) -> Unit
  ) {
    if (productIds.isEmpty()) {
      onDone(BillingResult.newBuilder().setResponseCode(BillingClient.BillingResponseCode.OK).build(), emptyList())
      return
    }

    val params = QueryProductDetailsParams.newBuilder()
      .setProductList(
        productIds.map { id ->
          QueryProductDetailsParams.Product.newBuilder()
            .setProductId(id)
            .setProductType(productType)
            .build()
        }
      )
      .build()

    billingClient.queryProductDetailsAsync(params) { billingResult, queryProductDetailsResult ->
      onDone(billingResult, queryProductDetailsResult.productDetailsList)
    }
  }

  private fun queryAllActiveEntitlements(
    onDone: (
      entitlements: WritableArray,
      errorStage: String?,
      errorCode: String?,
      errorMessage: String?
    ) -> Unit
  ) {
    val subsParams = QueryPurchasesParams.newBuilder()
      .setProductType(BillingClient.ProductType.SUBS)
      .build()
    val inappParams = QueryPurchasesParams.newBuilder()
      .setProductType(BillingClient.ProductType.INAPP)
      .build()

    billingClient.queryPurchasesAsync(subsParams) { subsResult, subsPurchases ->
      billingClient.queryPurchasesAsync(inappParams) { inappResult, inappPurchases ->
        if (subsResult.responseCode != BillingClient.BillingResponseCode.OK &&
          inappResult.responseCode != BillingClient.BillingResponseCode.OK
        ) {
          onDone(
            Arguments.createArray(),
            "query_purchases",
            billingCodeName(subsResult.responseCode),
            subsResult.debugMessage.ifBlank { "Unable to query active purchases." }
          )
          return@queryPurchasesAsync
        }

        val activePurchases = (subsPurchases + inappPurchases).filter { purchase ->
          purchase.purchaseState == Purchase.PurchaseState.PURCHASED &&
            purchase.products.any { it.startsWith(PRODUCT_ID_PREFIX) || ALL_PRODUCT_IDS.contains(it) }
        }

        if (activePurchases.isEmpty()) {
          onDone(Arguments.createArray(), null, null, null)
          return@queryPurchasesAsync
        }

        acknowledgeAllIfNeeded(activePurchases) { ackResults ->
          val entitlements = Arguments.createArray()
          activePurchases.forEachIndexed { index, purchase ->
            val ackOk = ackResults.getOrElse(index) { purchase.isAcknowledged }
            entitlements.pushMap(makeTransactionMap(purchase, acknowledgedOverride = ackOk))
          }
          onDone(entitlements, null, null, null)
        }
      }
    }
  }

  private fun acknowledgeAllIfNeeded(
    purchases: List<Purchase>,
    onDone: (List<Boolean>) -> Unit
  ) {
    if (purchases.isEmpty()) {
      onDone(emptyList())
      return
    }

    val results = MutableList(purchases.size) { false }
    var remaining = purchases.size
    val lock = Any()

    purchases.forEachIndexed { index, purchase ->
      acknowledgeIfNeeded(purchase) { ackOk, _ ->
        val finished: Boolean
        synchronized(lock) {
          results[index] = ackOk
          remaining -= 1
          finished = remaining == 0
        }
        if (finished) {
          onDone(results)
        }
      }
    }
  }

  private fun acknowledgeIfNeeded(
    purchase: Purchase,
    onDone: (acknowledged: Boolean, ackCode: String?) -> Unit
  ) {
    if (purchase.purchaseState != Purchase.PurchaseState.PURCHASED) {
      onDone(false, null)
      return
    }
    if (purchase.isAcknowledged) {
      onDone(true, "OK")
      return
    }

    val ackParams = AcknowledgePurchaseParams.newBuilder()
      .setPurchaseToken(purchase.purchaseToken)
      .build()

    billingClient.acknowledgePurchase(ackParams) { billingResult ->
      val ok = billingResult.responseCode == BillingClient.BillingResponseCode.OK
      onDone(ok, billingCodeName(billingResult.responseCode))
    }
  }

  private fun findRelevantPurchase(
    purchases: List<Purchase>?,
    expectedProductId: String?
  ): Purchase? {
    if (purchases.isNullOrEmpty()) return null
    if (!expectedProductId.isNullOrBlank()) {
      purchases.firstOrNull { it.products.contains(expectedProductId) }?.let { return it }
    }
    return purchases.firstOrNull { purchase ->
      purchase.products.any { it.startsWith(PRODUCT_ID_PREFIX) || ALL_PRODUCT_IDS.contains(it) }
    }
  }

  private fun selectBestOffer(details: ProductDetails): ProductDetails.SubscriptionOfferDetails? {
    val offers = details.subscriptionOfferDetails ?: return null
    if (offers.isEmpty()) return null

    // Prefer an eligible free trial offer first, then any intro offer, then base plan offer.
    return offers.firstOrNull { offer ->
      offer.pricingPhases.pricingPhaseList.firstOrNull()?.priceAmountMicros == 0L
    } ?: offers.firstOrNull { offer ->
      !offer.offerId.isNullOrBlank()
    } ?: offers.firstOrNull { offer ->
      offer.offerId.isNullOrBlank()
    } ?: offers.first()
  }

  private fun makeSubscriptionProductMap(
    details: ProductDetails,
    offer: ProductDetails.SubscriptionOfferDetails?
  ): WritableMap? {
    val phases = offer?.pricingPhases?.pricingPhaseList ?: return null
    if (phases.isEmpty()) return null

    val firstPhase = phases.first()
    val hasFreeTrial = firstPhase.priceAmountMicros == 0L
    val trialDays = if (hasFreeTrial) parseIsoPeriodDays(firstPhase.billingPeriod) else 0
    val recurringPhase = phases.lastOrNull { it.priceAmountMicros > 0L } ?: phases.last()

    return Arguments.createMap().apply {
      putString("id", details.productId)
      putString("displayName", cleanDisplayName(details))
      putString("description", details.description)
      putString("displayPrice", recurringPhase.formattedPrice)
      putDouble("priceAmount", recurringPhase.priceAmountMicros / 1_000_000.0)
      putString("currencyCode", recurringPhase.priceCurrencyCode)
      putString("type", "autoRenewable")
      putString("store", "google_play")
      putString("productType", "subs")
      putBoolean("hasFreeTrial", hasFreeTrial)
      putInt("trialDays", trialDays)
      putString("billingPeriod", recurringPhase.billingPeriod)
      putString("basePlanId", offer.basePlanId)
      offer.offerId?.let { putString("offerId", it) }
      putString("offerToken", offer.offerToken)
    }
  }

  private fun makeInAppProductMap(details: ProductDetails): WritableMap? {
    val offer = details.oneTimePurchaseOfferDetails ?: return null
    return Arguments.createMap().apply {
      putString("id", details.productId)
      putString("displayName", cleanDisplayName(details))
      putString("description", details.description)
      putString("displayPrice", offer.formattedPrice)
      putDouble("priceAmount", offer.priceAmountMicros / 1_000_000.0)
      putString("currencyCode", offer.priceCurrencyCode)
      putString("type", "nonConsumable")
      putString("store", "google_play")
      putString("productType", "inapp")
      putBoolean("hasFreeTrial", false)
      putInt("trialDays", 0)
    }
  }

  private fun cleanDisplayName(details: ProductDetails): String {
    if (details.name.isNotBlank()) return details.name
    return details.title.replace(Regex("\\s*\\([^)]*\\)$"), "").trim()
  }

  private fun makeTransactionMap(
    purchase: Purchase,
    acknowledgedOverride: Boolean? = null
  ): WritableMap {
    val productId = purchase.products.firstOrNull {
      it.startsWith(PRODUCT_ID_PREFIX) || ALL_PRODUCT_IDS.contains(it)
    }
      ?: purchase.products.firstOrNull()
      ?: ""
    val orderOrToken = purchase.orderId?.takeIf { it.isNotBlank() }
      ?: purchase.purchaseToken.take(36)
    val stateString = when (purchase.purchaseState) {
      Purchase.PurchaseState.PURCHASED -> "purchased"
      Purchase.PurchaseState.PENDING -> "pending"
      else -> "unspecified"
    }

    return Arguments.createMap().apply {
      putString("id", orderOrToken)
      putString("originalId", orderOrToken)
      putString("productId", productId)
      putString("purchaseDate", iso8601(purchase.purchaseTime))
      putString("purchaseToken", purchase.purchaseToken)
      putBoolean("acknowledged", acknowledgedOverride ?: purchase.isAcknowledged)
      putBoolean("autoRenewing", purchase.isAutoRenewing)
      putString("purchaseState", stateString)
      putString("store", "google_play")
      putString("environment", "production")
      putString("ownershipType", "purchased")
    }
  }

  private fun parseIsoPeriodDays(period: String?): Int {
    if (period.isNullOrBlank()) return 0
    val match = Regex("^P(\\d+)([DWMY])$", RegexOption.IGNORE_CASE).matchEntire(period.trim())
      ?: return 0
    val count = match.groupValues[1].toIntOrNull() ?: return 0
    return when (match.groupValues[2].uppercase(Locale.US)) {
      "D" -> count
      "W" -> count * 7
      "M" -> count * 30
      "Y" -> count * 365
      else -> 0
    }
  }

  private fun iso8601(epochMs: Long): String {
    val formatter = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).apply {
      timeZone = TimeZone.getTimeZone("UTC")
    }
    return formatter.format(Date(epochMs))
  }

  private fun billingCodeName(code: Int): String {
    return when (code) {
      BillingClient.BillingResponseCode.OK -> "OK"
      BillingClient.BillingResponseCode.USER_CANCELED -> "USER_CANCELED"
      BillingClient.BillingResponseCode.SERVICE_UNAVAILABLE -> "SERVICE_UNAVAILABLE"
      BillingClient.BillingResponseCode.BILLING_UNAVAILABLE -> "BILLING_UNAVAILABLE"
      BillingClient.BillingResponseCode.ITEM_UNAVAILABLE -> "ITEM_UNAVAILABLE"
      BillingClient.BillingResponseCode.DEVELOPER_ERROR -> "DEVELOPER_ERROR"
      BillingClient.BillingResponseCode.ERROR -> "ERROR"
      BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED -> "ITEM_ALREADY_OWNED"
      BillingClient.BillingResponseCode.ITEM_NOT_OWNED -> "ITEM_NOT_OWNED"
      BillingClient.BillingResponseCode.SERVICE_DISCONNECTED -> "SERVICE_DISCONNECTED"
      BillingClient.BillingResponseCode.NETWORK_ERROR -> "NETWORK_ERROR"
      BillingClient.BillingResponseCode.FEATURE_NOT_SUPPORTED -> "FEATURE_NOT_SUPPORTED"
      -3 -> "SERVICE_TIMEOUT"
      else -> "UNKNOWN_$code"
    }
  }
}
