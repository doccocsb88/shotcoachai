import { useEffect, useState } from 'react';

import {
  type PaywallDesignVariant,
  RemoteConfigService
} from '../../services/firebase/remoteConfigService';
import {
  resolvePaywallDesign,
  resolvePaywallDesignSync
} from '../../services/storage/paywallStorage';
import { type PaywallScreenProps, type PaywallType } from './paywallPlanUtils';
import { PaywallV1View } from './PaywallV1View';
import { PaywallV2View } from './PaywallV2View';

export type { PaywallScreenProps, PaywallType };

export function PaywallScreen(props: PaywallScreenProps) {
  const [design, setDesign] = useState<PaywallDesignVariant>(() =>
    resolvePaywallDesignSync(RemoteConfigService.getPaywallDesign())
  );

  useEffect(() => {
    let active = true;
    void resolvePaywallDesign(RemoteConfigService.getPaywallDesign()).then(resolved => {
      if (active) {
        setDesign(resolved);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  if (design === 'v1') {
    return <PaywallV1View {...props} />;
  }

  return <PaywallV2View {...props} />;
}
