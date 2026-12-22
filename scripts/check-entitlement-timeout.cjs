// Self-check: a store verify() that never settles must not block boot or lose premium.
// Run: node scripts/check-entitlement-timeout.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const babel = require('@babel/core');

const root = path.resolve(__dirname, '..');
const noop = () => undefined;
const lockConfig = {
  ai: { limit: 3, resetPeriod: 'none' },
  nonAi: {
    limit: 10,
    poolMode: 'shared',
    resetPeriod: 'none',
    film: { limit: 5 },
    pose: { limit: 5 }
  }
};
// One set per manager so the checks can run concurrently.
const createStubs = (store, storage) => ({
  'react-native': { AppState: { addEventListener: noop } },
  'react-native-encrypted-storage': {
    getItem: async key => storage.get(key) ?? null,
    setItem: async (key, value) => void storage.set(key, value),
    removeItem: async key => void storage.delete(key)
  },
  '../firebase/remoteConfigService': { RemoteConfigService: { getLockConfig: () => lockConfig } },
  '../photo-recipes/photoRecipeLibrary': { isPremiumRecipe: () => false },
  '../purchase/PurchaseService': {
    PurchaseService: { subscribeToPurchaseUpdates: noop, verify: () => store.verify() }
  },
  '../tracking/trackingCommerce': {
    consumePendingPurchaseProduct: async () => false,
    productPlanVariant: id => (id.includes('lifetime') ? 'lifetime' : 'unknown')
  },
  '../tracking/TrackingManager': { TrackingManager: { identity: { setUserProperties: noop } } },
  './usageLimits': { isDebugUsageEnvironment: () => false }
});
let stubs = {};

const load = Module._load;
Module._load = (request, ...rest) => stubs[request] ?? load(request, ...rest);
require.extensions['.ts'] = (module, filename) =>
  module._compile(
    babel.transformSync(fs.readFileSync(filename, 'utf8'), {
      filename,
      cwd: root,
      configFile: false,
      babelrc: false,
      presets: ['babel-preset-expo'],
      caller: { name: 'metro', platform: 'ios' }
    }).code,
    filename
  );

const modulePath = path.join(root, 'src/services/user/UserManager.ts');
const freshManager = verify => {
  const store = { verify };
  stubs = createStubs(store, new Map());
  delete require.cache[modulePath];
  return { manager: require(modulePath).UserManager, store };
};
const settlesWithin = (promise, ms) =>
  Promise.race([
    promise.then(() => true),
    new Promise(resolve => setTimeout(() => resolve(false), ms))
  ]);
const premium = {
  isPremium: true,
  activeEntitlements: [{ productId: 'co.q7labs.shotcoachai.lifetime1' }]
};
const free = { isPremium: false, activeEntitlements: [] };
const never = () => new Promise(noop);

const checks = {
  'normal boot applies the result immediately': async () => {
    const { manager, store } = freshManager(async () => premium);
    assert(await settlesWithin(manager.ensureReady(), 500));
    assert.equal(manager.getState().activePlanId, 'lifetime');
    store.verify = async () => free;
    await manager.refresh();
    assert.equal(manager.getState().isPremium, false);
  },
  'hung verify is bounded and a later refresh applies premium': async () => {
    const { manager, store } = freshManager(never);
    assert(await settlesWithin(manager.ensureReady(), 6_000), 'ensureReady never settled');
    assert.equal(manager.getState().isPremium, false);
    store.verify = async () => premium;
    assert(await settlesWithin(manager.refresh(), 500), 'refresh still blocked');
    assert.equal(manager.getState().isPremium, true);
  },
  'late verify applies premium': async () => {
    let resolveVerify;
    const { manager } = freshManager(() => new Promise(resolve => (resolveVerify = resolve)));
    assert(await settlesWithin(manager.ensureReady(), 6_000), 'ensureReady never settled');
    resolveVerify(premium);
    await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(manager.getState().subscriptionStatus, 'pro_lifetime');
  },
  'timeout keeps known premium': async () => {
    const { manager, store } = freshManager(async () => premium);
    await manager.ensureReady();
    store.verify = never;
    assert(await settlesWithin(manager.refresh(), 6_000), 'refresh never settled');
    assert.equal(manager.getState().activePlanId, 'lifetime');
  },
  'credits consumed while verify hangs are kept': async () => {
    const { manager } = freshManager(never);
    const ready = manager.ensureReady();
    await new Promise(resolve => setTimeout(resolve, 50));
    await manager.consumeAiCredit();
    assert(await settlesWithin(ready, 6_000), 'ensureReady never settled');
    assert.equal(manager.getState().aiCreditsUsed, 1);
  }
};

for (const [name, check] of Object.entries(checks)) {
  check().then(
    () => console.log(`ok   ${name}`),
    error => {
      process.exitCode = 1;
      console.error(`FAIL ${name}: ${error.message}`);
    }
  );
}
