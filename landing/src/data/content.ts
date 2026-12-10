export type Lang = 'en' | 'vi';

export const APP_STORE_URL = 'https://apps.apple.com/app/id6773058480';
export const GOOGLE_PLAY_URL = 'https://play.google.com/store/apps/details?id=co.q7labs.shotcoachai';
export const SUPPORT_EMAIL = 'mrhaihcmus@gmail.com';

export interface CoachScene {
  id: 'coastal' | 'archway' | 'cafe';
  label: string;
  caption: string;
  beforeImg: string;
  afterImg: string;
  width: number;
  height: number;
  aspectClass: string;
  beforeAlt: string;
  afterAlt: string;
  notes: Array<{
    area: string;
    direction: string;
  }>;
}

export interface PoseScene {
  id: 'cobalt' | 'couple' | 'street';
  label: string;
  collectionName: string;
  caption: string;
  photoImg: string;
  outlineImg: string;
  width: number;
  height: number;
  aspectClass: string;
  alt: string;
}

export interface FilmRecipeTile {
  id: string;
  frameCode: string;
  name: string;
  simulation: string;
  mood: string;
  img: string;
  alt: string;
}

export type DarkroomCategory = 'all' | 'recommended' | 'portrait' | 'lighting' | 'background' | 'advanced';

export interface DarkroomToolItem {
  id: string;
  category: Exclude<DarkroomCategory, 'all'>;
  title: string;
  summary: string;
  iconKey:
    | 'sparkle'
    | 'crop'
    | 'sun'
    | 'palette'
    | 'arrowsOut'
    | 'aperture'
    | 'imageSquare'
    | 'eraser'
    | 'frameCorners'
    | 'userFocus';
}

export interface WorkflowStep {
  title: string;
  description: string;
  iconKey: 'camera' | 'compass' | 'sliders';
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface LandingCopy {
  brandName: string;
  skipToContent: string;
  nav: {
    links: Array<{ href: string; label: string }>;
    downloadCta: string;
    scanQrCta: string;
    openMenu: string;
    closeMenu: string;
    finishGroupLabel: string;
    finishLabels: {
      silver_cobalt: string;
      pewter_crimson: string;
      gunmetal_cyan: string;
      carbon_emerald: string;
    };
    switchLangLabel: string;
  };
  hero: {
    headline: string;
    subtext: string;
    iosCta: string;
    androidCta: string;
    imageAlt: string;
  };
  coach: {
    eyebrow: string;
    headline: string;
    subtext: string;
    beforeLabel: string;
    afterLabel: string;
    dragHint: string;
    sliderAriaLabel: string;
    scenes: CoachScene[];
  };
  poseLab: {
    headline: string;
    subtext: string;
    opacityLabel: string;
    toggleShow: string;
    toggleHide: string;
    collectionsHeading: string;
    collections: string[];
    scenes: PoseScene[];
  };
  films: {
    headline: string;
    subtext: string;
    specs: Array<{ label: string; value: string }>;
    tiles: FilmRecipeTile[];
  };
  darkroom: {
    eyebrow: string;
    headline: string;
    subtext: string;
    categories: Array<{ id: DarkroomCategory; label: string }>;
    tools: DarkroomToolItem[];
  };
  workflowFaq: {
    workflowHeadline: string;
    steps: WorkflowStep[];
    faqHeadline: string;
    faqs: FaqItem[];
  };
  qrModal: {
    title: string;
    subtitle: string;
    iosTitle: string;
    iosStoreHint: string;
    androidTitle: string;
    androidStoreHint: string;
    closeLabel: string;
  };
  mobileDock: {
    iosCta: string;
    androidCta: string;
    otherPlatformLabel: string;
  };
  ctaFooter: {
    headline: string;
    subtext: string;
    iosCta: string;
    androidCta: string;
    scanQrCta: string;
    compatibility: string;
    navTitle: string;
    legalTitle: string;
    privacyIos: string;
    privacyAndroid: string;
    terms: string;
    contactLabel: string;
    copyright: string;
  };
}

export const COPY: Record<Lang, LandingCopy> = {
  en: {
    brandName: 'ShotCoach AI',
    skipToContent: 'Skip to main content',
    nav: {
      links: [
        { href: '#coach', label: 'AI Coach' },
        { href: '#poses', label: 'Pose Camera' },
        { href: '#films', label: 'Film Recipes' },
        { href: '#darkroom', label: 'Darkroom' }
      ],
      downloadCta: 'Download App',
      scanQrCta: 'Scan QR',
      openMenu: 'Open navigation menu',
      closeMenu: 'Close navigation menu',
      finishGroupLabel: 'Camera body finish',
      finishLabels: {
        silver_cobalt: 'Silver Cobalt (Light)',
        pewter_crimson: 'Pewter Crimson (Light)',
        gunmetal_cyan: 'Gunmetal Cyan (Dark)',
        carbon_emerald: 'Carbon Emerald (Dark)'
      },
      switchLangLabel: 'Switch language to Vietnamese'
    },
    hero: {
      headline: 'Direct every shot before you press the shutter.',
      subtext:
        'Live pose camera overlays, instant framing critique, and 21 analog film recipes built into one viewfinder.',
      iosCta: 'Download for iOS',
      androidCta: 'Get on Android',
      imageAlt: 'First-person camera viewfinder framing an evening bistro portrait with ShotCoach AI'
    },
    coach: {
      eyebrow: 'AI COACH',
      headline: 'Fix a stiff test shot on the spot.',
      subtext:
        'Snap one frame at any travel spot. ShotCoach AI checks framing, posture, and light so your next click looks natural.',
      beforeLabel: 'Test shot',
      afterLabel: 'Coached shot',
      dragHint: 'Drag divider to compare',
      sliderAriaLabel: 'Compare test shot before and coached shot after',
      scenes: [
        {
          id: 'coastal',
          label: 'Coastal Terrace',
          caption: 'Same terrace, same midday light. Resting one hand on the stone rail opens the shoulder line.',
          beforeImg: '/images/coach-coastal-before.webp',
          afterImg: '/images/coach-coastal-after.webp',
          width: 1100,
          height: 1100,
          aspectClass: 'aspect-square max-w-[580px]',
          beforeAlt: 'Before coaching: person standing straight and stiff on a coastal stone terrace',
          afterAlt: 'After coaching: relaxed three-quarter turn leaning lightly on the stone balustrade',
          notes: [
            { area: 'Posture', direction: 'Shift weight onto the back foot and rest one hand lightly on the stone rail.' },
            { area: 'Framing', direction: 'Keep the sea horizon level across the upper third instead of cutting behind the head.' },
            { area: 'Light', direction: 'Turn 30 degrees toward the open sky so soft daylight lifts the face evenly.' }
          ]
        },
        {
          id: 'archway',
          label: 'Stone Archway',
          caption: 'Stepping one pace forward in mid-stride breaks the flat tourist stance inside historic alleys.',
          beforeImg: '/images/coach-archway-before.webp',
          afterImg: '/images/coach-archway-after.webp',
          width: 1200,
          height: 675,
          aspectClass: 'aspect-video max-w-[760px]',
          beforeAlt: 'Before coaching: flat front-facing stance centered under a stone archway',
          afterAlt: 'After coaching: natural mid-step pose angled lightly under the stone arch',
          notes: [
            { area: 'Movement', direction: 'Take half a step forward with the front knee relaxed so the coat drapes naturally.' },
            { area: 'Depth', direction: 'Center the subject inside the inner sunlit arch to separate foreground and alley.' },
            { area: 'Angle', direction: 'Lower the camera to chest height to frame the full cobblestone lane.' }
          ]
        },
        {
          id: 'cafe',
          label: 'Window Cafe',
          caption: 'Turning slightly toward the wooden window turns flat indoor lighting into warm rim highlights.',
          beforeImg: '/images/coach-cafe-before.webp',
          afterImg: '/images/coach-cafe-after.webp',
          width: 1100,
          height: 1100,
          aspectClass: 'aspect-square max-w-[580px]',
          beforeAlt: 'Before coaching: stiff seated portrait at a cafe table looking straight ahead',
          afterAlt: 'After coaching: warm window-lit cafe portrait holding a coffee cup naturally',
          notes: [
            { area: 'Hands', direction: 'Place one hand gently around the ceramic cup to anchor the foreground.' },
            { area: 'Light', direction: 'Angle your torso toward the wooden window frame for soft directional warmth.' },
            { area: 'Head tilt', direction: 'Drop the front shoulder slightly and turn the chin gently toward the lens.' }
          ]
        }
      ]
    },
    poseLab: {
      headline: '90+ live pose outlines right inside your camera.',
      subtext:
        'Pick from 15 curated pose collections, preview the crisp outline over your live scene, and hand your phone to anyone with confidence.',
      opacityLabel: 'Outline opacity',
      toggleShow: 'Show outline',
      toggleHide: 'Hide outline',
      collectionsHeading: '15 curated pose collections',
      collections: [
        'Minimalist Cafe',
        'Sidewalk & Garden Cafe',
        'Dinner & Wine Date',
        'Men Urban Street',
        'Museum & Bookstore',
        'Cozy Home & Window',
        'Paris Eiffel',
        'Beach & Coastal'
      ],
      scenes: [
        {
          id: 'cobalt',
          label: 'Cobalt Stairs',
          collectionName: 'Solo Travel & Sunlit Steps',
          caption: 'Raising one hand lightly toward the brow and stepping diagonally creates clean movement on cobalt stairs.',
          photoImg: '/images/pose-cobalt.webp',
          outlineImg: '/images/pose-cobalt-outline.webp',
          width: 1200,
          height: 675,
          aspectClass: 'aspect-video',
          alt: 'Woman in rust-red sundress standing on sunlit cobalt blue stairs with matching live AI pose outline'
        },
        {
          id: 'couple',
          label: 'Coastal Couple',
          collectionName: 'Couples & Golden Hour Walks',
          caption: 'Two-person guide outlines keep eye contact, walking stride, and horizon balance effortless.',
          photoImg: '/images/pose-couple.webp',
          outlineImg: '/images/pose-couple-outline.webp',
          width: 1200,
          height: 675,
          aspectClass: 'aspect-video',
          alt: 'Couple walking hand in hand along a coastal stone overlook with live pose outline overlay'
        },
        {
          id: 'street',
          label: 'Outdoor Duo',
          collectionName: 'Friends & Outdoor Walks',
          caption: 'Asymmetric raised-arm and relaxed-hands-behind-head outlines keep duo shots playful and balanced.',
          photoImg: '/images/pose-street.webp',
          outlineImg: '/images/pose-street-outline.webp',
          width: 680,
          height: 680,
          aspectClass: 'aspect-square max-w-[460px] mx-auto',
          alt: 'Two friends posing on an outdoor park walkway aligned inside a live AI pose outline'
        }
      ]
    },
    films: {
      headline: '21 analog film recipes, tuned like a classic rangefinder.',
      subtext:
        'Each recipe pairs color chrome, white-balance shift, highlight roll-off, and grain structure for realistic 35mm depth.',
      specs: [
        { label: 'Color Chrome', value: 'Weak / Strong' },
        { label: 'White Balance', value: 'Red & Blue Shift' },
        { label: 'Dynamic Range', value: 'DR200 to DR400' },
        { label: 'Film Grain', value: 'Small / Natural' }
      ],
      tiles: [
        {
          id: 'analog-studio',
          frameCode: '35MM - 01',
          name: 'Analog Studio',
          simulation: 'Warm Chrome',
          mood: 'Warm morning table contrast and crisp film edges',
          img: '/images/film-analog-studio.webp',
          alt: 'Analog film contact sheet and phone portrait under warm cafe sunlight'
        },
        {
          id: 'blue-hour',
          frameCode: '35MM - 02',
          name: 'Blue Hour',
          simulation: 'Classic Chrome',
          mood: 'Deep cobalt twilight and warm waterfront bokeh',
          img: '/images/film-bluehour.webp',
          alt: 'Twilight waterfront portrait graded with the Blue Hour film recipe'
        },
        {
          id: 'amber-slide',
          frameCode: '35MM - 03',
          name: 'Amber Slide G4',
          simulation: 'Warm Positive',
          mood: 'Golden sunlit stone alleys and balanced skin tones',
          img: '/images/film-amber-slide.webp',
          alt: 'Sunlit European alley portrait graded with Amber Slide G4 film recipe'
        },
        {
          id: 'sakura-street',
          frameCode: '35MM - 04',
          name: 'Sakura Street',
          simulation: 'Retro Negative',
          mood: 'Soft pastel spring streets with delicate grain',
          img: '/images/film-sakura.webp',
          alt: 'Cherry blossom street portrait graded with Sakura Street film recipe'
        },
        {
          id: 'golden-dusk',
          frameCode: '35MM - 05',
          name: 'Golden Dusk',
          simulation: 'Cinema 400',
          mood: 'Warm cafe lantern glow against cool dusk stone',
          img: '/images/film-golden-dusk.webp',
          alt: 'Woman in trench coat turning back on a cobbled street at dusk'
        },
        {
          id: 'coastal-blue',
          frameCode: '35MM - 06',
          name: 'Coastal Blue Day',
          simulation: 'Bright Chrome',
          mood: 'Breezy daylight blues and crisp summer highlights',
          img: '/images/film-coastal.webp',
          alt: 'Bright coastal portrait graded with Coastal Blue Day film recipe'
        },
        {
          id: 'golden-hour',
          frameCode: '35MM - 07',
          name: 'Golden Hour',
          simulation: 'Sunset Negative',
          mood: 'Warm coastal rim light with gentle shadow roll-off',
          img: '/images/film-golden-hour.webp',
          alt: 'Couple smiling on a sunlit sea wall at golden hour'
        },
        {
          id: 'beach-walk',
          frameCode: '35MM - 08',
          name: 'Beach Walk',
          simulation: 'Soft Daylight',
          mood: 'Open sunset horizon and clean natural warmth',
          img: '/images/film-beach-walk.webp',
          alt: 'Couple walking barefoot along a sunset shoreline'
        }
      ]
    },
    darkroom: {
      eyebrow: 'AI DARKROOM',
      headline: '10 focused tools that keep the photo yours.',
      subtext:
        'Refine lighting, composition, skin texture, or distracting objects after the shot without replacing faces or inventing fake backgrounds.',
      categories: [
        { id: 'all', label: 'All 10 Tools' },
        { id: 'recommended', label: 'Recommended' },
        { id: 'portrait', label: 'Portrait' },
        { id: 'lighting', label: 'Lighting' },
        { id: 'background', label: 'Background' },
        { id: 'advanced', label: 'Advanced' }
      ],
      tools: [
        {
          id: 'enhance_photo',
          category: 'recommended',
          title: 'Enhance Photo',
          summary: 'Subtle clarity, exposure, and noise cleanup while preserving natural identity and original scene.',
          iconKey: 'sparkle'
        },
        {
          id: 'better_composition',
          category: 'recommended',
          title: 'Better Composition',
          summary: 'Reframe for Rule of Thirds, clean symmetry, or balanced travel framing.',
          iconKey: 'crop'
        },
        {
          id: 'smooth_skin',
          category: 'portrait',
          title: 'Smooth Skin',
          summary: 'Gently soften temporary blemishes and under-eye shadows while keeping real pores and texture.',
          iconKey: 'userFocus'
        },
        {
          id: 'light_color',
          category: 'lighting',
          title: 'Light & Color',
          summary: 'Recover dark shadows, fix white balance, and harmonize tone without artificial HDR looks.',
          iconKey: 'sun'
        },
        {
          id: 'restore_color',
          category: 'lighting',
          title: 'Restore Color',
          summary: 'Revive flat or washed-out travel shots with accurate skin tones and balanced saturation.',
          iconKey: 'palette'
        },
        {
          id: 'background_boost',
          category: 'background',
          title: 'Background Boost',
          summary: 'Clean background clutter and add subtle subject separation that fits the real lens.',
          iconKey: 'aperture'
        },
        {
          id: 'replace_background',
          category: 'background',
          title: 'Replace Background',
          summary: 'Place your untouched subject into a studio, sunset beach, or street scene with matching perspective.',
          iconKey: 'imageSquare'
        },
        {
          id: 'upscale',
          category: 'advanced',
          title: 'Upscale 2K/4K',
          summary: 'Recover edge crispness and clean compression artifacts without altering facial features.',
          iconKey: 'arrowsOut'
        },
        {
          id: 'remove_object',
          category: 'advanced',
          title: 'Remove Object',
          summary: 'Erase background passersby, power lines, or stray items while keeping surrounding texture natural.',
          iconKey: 'eraser'
        },
        {
          id: 'expand_frame',
          category: 'advanced',
          title: 'Expand Frame',
          summary: 'Extend sky or margins outward naturally when a crop feels too tight around your subject.',
          iconKey: 'frameCorners'
        }
      ]
    },
    workflowFaq: {
      workflowHeadline: 'From camera roll panic to keepers in seconds.',
      steps: [
        {
          title: 'Open the live camera',
          description: 'Pick Pose mode for 90+ scene-matched outlines, or snap one test frame in Coach mode.',
          iconKey: 'camera'
        },
        {
          title: 'Align and reshoot',
          description: 'Follow the clear posture, framing, and light cues or pin an AI Reference inside your viewfinder.',
          iconKey: 'compass'
        },
        {
          title: 'Finish in Darkroom',
          description: 'Apply one of 21 analog film recipes or clean up distractions with 10 focused AI tools.',
          iconKey: 'sliders'
        }
      ],
      faqHeadline: 'Common questions',
      faqs: [
        {
          question: 'Does ShotCoach AI change my face or invent fake photos?',
          answer:
            'No. Live Pose Camera and AI Coach guide you to take a better real photograph on the spot. Darkroom tools preserve identity, facial structure, and natural texture rather than generating artificial faces.'
        },
        {
          question: 'Can anyone else hold my phone and still get the framing right?',
          answer:
            'Yes. Turn on a live Pose Outline or pin an AI Reference thumbnail in the corner of the camera so a friend or passerby only needs to line up the frame and tap the shutter.'
        },
        {
          question: 'How many poses and film recipes are included?',
          answer:
            'The catalog includes 15 curated pose collections with 90+ outlines for solo portraits, cafes, couples, and travel spots, plus 21 analog film recipes and 10 AI Darkroom tools.'
        },
        {
          question: 'Which devices are supported?',
          answer:
            'ShotCoach AI runs on iPhone and iPad (iOS 16.4 or later) via the App Store, and on Android phones via Google Play.'
        }
      ]
    },
    qrModal: {
      title: 'Scan to download ShotCoach AI',
      subtitle: 'Point your phone camera at either code to open the store listing directly.',
      iosTitle: 'iPhone & iPad',
      iosStoreHint: 'Open App Store',
      androidTitle: 'Android',
      androidStoreHint: 'Open Google Play',
      closeLabel: 'Close QR modal'
    },
    mobileDock: {
      iosCta: 'Download for iOS',
      androidCta: 'Get on Android',
      otherPlatformLabel: 'Switch store'
    },
    ctaFooter: {
      headline: 'Bring a pocket photo director on every trip.',
      subtext: 'Download ShotCoach AI free on iOS and Android.',
      iosCta: 'Download for iOS',
      androidCta: 'Get on Android',
      scanQrCta: 'Scan QR Code',
      compatibility: 'Requires iOS 16.4+ or Android',
      navTitle: 'Product',
      legalTitle: 'Legal & Support',
      privacyIos: 'Privacy Policy (iOS)',
      privacyAndroid: 'Privacy Policy (Android)',
      terms: 'Terms of Use',
      contactLabel: 'Support',
      copyright: 'ShotCoach AI. All rights reserved.'
    }
  },
  vi: {
    brandName: 'ShotCoach AI',
    skipToContent: 'Chuyển đến nội dung chính',
    nav: {
      links: [
        { href: '#coach', label: 'AI Coach' },
        { href: '#poses', label: 'Khung Dáng AI' },
        { href: '#films', label: 'Màu Phim' },
        { href: '#darkroom', label: 'Darkroom' }
      ],
      downloadCta: 'Tải Ứng Dụng',
      scanQrCta: 'Quét QR',
      openMenu: 'Mở menu điều hướng',
      closeMenu: 'Đóng menu điều hướng',
      finishGroupLabel: 'Màu thân máy ảnh',
      finishLabels: {
        silver_cobalt: 'Silver Cobalt (Sáng)',
        pewter_crimson: 'Pewter Crimson (Sáng ấm)',
        gunmetal_cyan: 'Gunmetal Cyan (Tối)',
        carbon_emerald: 'Carbon Emerald (Tối)'
      },
      switchLangLabel: 'Chuyển ngôn ngữ sang Tiếng Anh'
    },
    hero: {
      headline: 'Làm chủ mọi khung hình trước khi bấm máy.',
      subtext:
        'Khung dáng AI trực tiếp trên camera, góp ý bố cục tức thì và 21 công thức màu phim trong một ống ngắm.',
      iosCta: 'Tải cho iOS',
      androidCta: 'Tải trên Android',
      imageAlt: 'Góc nhìn ống ngắm camera chụp chân dung quán bistro buổi tối cùng ShotCoach AI'
    },
    coach: {
      eyebrow: 'AI COACH',
      headline: 'Cứu bức ảnh đứng đơ ngay tại chỗ.',
      subtext:
        'Chụp thử một tấm ở bất kỳ đâu. AI Coach kiểm tra bố cục, dáng đứng và ánh sáng để cú bấm tiếp theo tự nhiên hơn.',
      beforeLabel: 'Ảnh chụp thử',
      afterLabel: 'Sau khi chỉnh',
      dragHint: 'Kéo thanh chia để so sánh',
      sliderAriaLabel: 'So sánh ảnh chụp thử trước và sau khi AI Coach hướng dẫn',
      scenes: [
        {
          id: 'coastal',
          label: 'Ban Công Biển',
          caption: 'Cùng một góc ban công và ánh nắng trưa. Đặt nhẹ một tay lên lan can đá giúp bờ vai thả lỏng ngay.',
          beforeImg: '/images/coach-coastal-before.webp',
          afterImg: '/images/coach-coastal-after.webp',
          width: 1100,
          height: 1100,
          aspectClass: 'aspect-square max-w-[580px]',
          beforeAlt: 'Trước khi hướng dẫn: đứng thẳng và cứng người trên ban công ven biển',
          afterAlt: 'Sau khi hướng dẫn: xoay nhẹ góc 3/4 và đặt tay tự nhiên lên lan can đá',
          notes: [
            { area: 'Tư thế', direction: 'Dồn trọng tâm sang chân sau và chạm nhẹ một tay lên lan can đá.' },
            { area: 'Bố cục', direction: 'Giữ đường chân trời thẳng ở phần ba trên thay vì cắt ngang đầu.' },
            { area: 'Ánh sáng', direction: 'Xoay 30 độ hướng ra khoảng trời sáng để ánh sáng phủ đều khuôn mặt.' }
          ]
        },
        {
          id: 'archway',
          label: 'Cổng Vòm Đá',
          caption: 'Bước nhẹ một nhịp chân thay vì đứng nghiêm giữa cổng vòm giúp ảnh phố cổ có chiều sâu tự nhiên.',
          beforeImg: '/images/coach-archway-before.webp',
          afterImg: '/images/coach-archway-after.webp',
          width: 1200,
          height: 675,
          aspectClass: 'aspect-video max-w-[760px]',
          beforeAlt: 'Trước khi hướng dẫn: đứng chính diện cứng đơ dưới cổng vòm đá',
          afterAlt: 'Sau khi hướng dẫn: bước chân nhẹ và xoay người tự nhiên dưới vòm đá',
          notes: [
            { area: 'Chuyển động', direction: 'Bước nửa bước tới trước, thả lỏng đầu gối để vạt áo khoác rủ mềm mại.' },
            { area: 'Chiều sâu', direction: 'Đứng đúng phần vòm sáng bên trong để tách biệt chủ thể khỏi con ngõ.' },
            { area: 'Góc máy', direction: 'Hạ máy ngang tầm ngực để lấy trọn chiều dài con đường lát đá.' }
          ]
        },
        {
          id: 'cafe',
          label: 'Quán Cafe Cửa Sổ',
          caption: 'Xoay nhẹ người về phía khung cửa sổ gỗ biến ánh sáng trong nhà thành vệt sáng ấm tự nhiên.',
          beforeImg: '/images/coach-cafe-before.webp',
          afterImg: '/images/coach-cafe-after.webp',
          width: 1100,
          height: 1100,
          aspectClass: 'aspect-square max-w-[580px]',
          beforeAlt: 'Trước khi hướng dẫn: ngồi thẳng lưng nhìn cứng vào ống kính tại quán cafe',
          afterAlt: 'Sau khi hướng dẫn: chân dung bên cửa sổ cafe cầm tách latte tự nhiên',
          notes: [
            { area: 'Đặt tay', direction: 'Đặt nhẹ một tay ôm quai tách sứ để tạo điểm tựa tự nhiên cho tiền cảnh.' },
            { area: 'Ánh sáng', direction: 'Xoay thân người hướng về cửa sổ gỗ để đón ánh nắng xiên ấm áp.' },
            { area: 'Góc mặt', direction: 'Hạ nhẹ vai trước và nghiêng cằm một chút về phía ống kính.' }
          ]
        }
      ]
    },
    poseLab: {
      headline: 'Hơn 90 khung dáng AI chiếu trực tiếp trên camera.',
      subtext:
        'Chọn từ 15 bộ sưu tập dáng chụp, bật đường viền chuẩn tỷ lệ ngay trên màn hình và tự tin nhờ bất kỳ ai bấm máy.',
      opacityLabel: 'Độ rõ khung viền',
      toggleShow: 'Hiện khung dáng',
      toggleHide: 'Ẩn khung dáng',
      collectionsHeading: '15 bộ sưu tập dáng chọn lọc',
      collections: [
        'Minimalist Cafe',
        'Sidewalk & Garden Cafe',
        'Dinner & Wine Date',
        'Men Urban Street',
        'Museum & Bookstore',
        'Cozy Home & Window',
        'Paris Eiffel',
        'Beach & Coastal'
      ],
      scenes: [
        {
          id: 'cobalt',
          label: 'Bậc Thang Cobalt',
          collectionName: 'Solo Travel & Sunlit Steps',
          caption: 'Đưa nhẹ một tay che nắng và bước chéo chân giúp dáng đứng trên bậc thang xanh tự nhiên, thanh thoát.',
          photoImg: '/images/pose-cobalt.webp',
          outlineImg: '/images/pose-cobalt-outline.webp',
          width: 1200,
          height: 675,
          aspectClass: 'aspect-video',
          alt: 'Cô gái mặc váy đỏ đất đứng trên bậc thang xanh cobalt khớp khung dáng AI'
        },
        {
          id: 'couple',
          label: 'Cặp Đôi Ven Biển',
          collectionName: 'Couples & Golden Hour Walks',
          caption: 'Khung dáng đôi giữ khoảng cách tự nhiên, nhịp bước và ánh nhìn giữa hai người.',
          photoImg: '/images/pose-couple.webp',
          outlineImg: '/images/pose-couple-outline.webp',
          width: 1200,
          height: 675,
          aspectClass: 'aspect-video',
          alt: 'Cặp đôi nắm tay đi dạo ven biển với khung dáng AI trực tiếp'
        },
        {
          id: 'street',
          label: 'Dạo Công Viên Đôi',
          collectionName: 'Friends & Outdoor Walks',
          caption: 'Đường viền tạo dáng đôi với một tay giơ cao và dáng tựa tay sau đầu giúp khung hình trẻ trung, tự nhiên.',
          photoImg: '/images/pose-street.webp',
          outlineImg: '/images/pose-street-outline.webp',
          width: 680,
          height: 680,
          aspectClass: 'aspect-square max-w-[460px] mx-auto',
          alt: 'Hai người bạn tạo dáng trên lối đi công viên ngoài trời khớp với khung dáng AI'
        }
      ]
    },
    films: {
      headline: '21 công thức màu phim, tinh chỉnh chuẩn máy ảnh cơ.',
      subtext:
        'Mỗi công thức kết hợp sắc độ phim, dịch chuyển cân bằng trắng, dải sáng và hạt phim để giữ chiều sâu 35mm chân thực.',
      specs: [
        { label: 'Color Chrome', value: 'Weak / Strong' },
        { label: 'Cân bằng trắng', value: 'Trục Đỏ & Xanh' },
        { label: 'Dải sáng', value: 'DR200 đến DR400' },
        { label: 'Hạt phim', value: 'Hạt mịn tự nhiên' }
      ],
      tiles: [
        {
          id: 'analog-studio',
          frameCode: '35MM - 01',
          name: 'Analog Studio',
          simulation: 'Warm Chrome',
          mood: 'Ánh nắng bàn cà phê buổi sáng và viền phim 35mm sắc nét',
          img: '/images/film-analog-studio.webp',
          alt: 'Cuộn phim tráng 35mm và chân dung nắng sớm trên bàn cà phê'
        },
        {
          id: 'blue-hour',
          frameCode: '35MM - 02',
          name: 'Blue Hour',
          simulation: 'Classic Chrome',
          mood: 'Sắc xanh chạng vạng sâu và ánh đèn phố ấm',
          img: '/images/film-bluehour.webp',
          alt: 'Ảnh chân dung bên sông lúc hoàng hôn xanh với màu phim Blue Hour'
        },
        {
          id: 'amber-slide',
          frameCode: '35MM - 03',
          name: 'Amber Slide G4',
          simulation: 'Warm Positive',
          mood: 'Nắng vàng trên phố đá cổ và tông da ấm áp',
          img: '/images/film-amber-slide.webp',
          alt: 'Ảnh chân dung ngõ đá nắng vàng với màu phim Amber Slide G4'
        },
        {
          id: 'sakura-street',
          frameCode: '35MM - 04',
          name: 'Sakura Street',
          simulation: 'Retro Negative',
          mood: 'Phố xuân Nhật Bản dịu nhẹ cùng hạt phim mỏng',
          img: '/images/film-sakura.webp',
          alt: 'Ảnh chân dung dưới hàng hoa anh đào với màu phim Sakura Street'
        },
        {
          id: 'golden-dusk',
          frameCode: '35MM - 05',
          name: 'Golden Dusk',
          simulation: 'Cinema 400',
          mood: 'Ánh đèn lồng ấm tương phản trên phố đá chiều tà',
          img: '/images/film-golden-dusk.webp',
          alt: 'Cô gái mặc áo măng tô ngoái nhìn trên con phố lát đá lúc hoàng hôn'
        },
        {
          id: 'coastal-blue',
          frameCode: '35MM - 06',
          name: 'Coastal Blue Day',
          simulation: 'Bright Chrome',
          mood: 'Sắc xanh biển trong trẻo dưới nắng hè',
          img: '/images/film-coastal.webp',
          alt: 'Ảnh chân dung ven biển ngày nắng với màu phim Coastal Blue Day'
        },
        {
          id: 'golden-hour',
          frameCode: '35MM - 07',
          name: 'Golden Hour',
          simulation: 'Sunset Negative',
          mood: 'Viền nắng chiều ven biển ấm áp cùng chuyển vùng tối êm',
          img: '/images/film-golden-hour.webp',
          alt: 'Cặp đôi mỉm cười bên bờ tường đá ven biển lúc nắng vàng'
        },
        {
          id: 'beach-walk',
          frameCode: '35MM - 08',
          name: 'Beach Walk',
          simulation: 'Soft Daylight',
          mood: 'Đường chân trời hoàng hôn rộng mở và sắc da tự nhiên',
          img: '/images/film-beach-walk.webp',
          alt: 'Cặp đôi đi chân trần dọc bờ biển lúc hoàng hôn'
        }
      ]
    },
    darkroom: {
      eyebrow: 'AI DARKROOM',
      headline: '10 công cụ hậu kỳ giữ trọn nét thật của bạn.',
      subtext:
        'Chỉnh ánh sáng, bố cục, làm dịu khuyết điểm da hay xóa vật thể thừa mà không làm biến dạng khuôn mặt.',
      categories: [
        { id: 'all', label: 'Tất cả 10 công cụ' },
        { id: 'recommended', label: 'Khuyên dùng' },
        { id: 'portrait', label: 'Chân dung' },
        { id: 'lighting', label: 'Ánh sáng' },
        { id: 'background', label: 'Hậu cảnh' },
        { id: 'advanced', label: 'Nâng cao' }
      ],
      tools: [
        {
          id: 'enhance_photo',
          category: 'recommended',
          title: 'Nâng Cấp Ảnh',
          summary: 'Làm trong ảnh, cân sáng và giảm nhiễu nhẹ mà vẫn giữ nguyên gương mặt và bối cảnh.',
          iconKey: 'sparkle'
        },
        {
          id: 'better_composition',
          category: 'recommended',
          title: 'Cải Thiện Bố Cục',
          summary: 'Căn lại khung hình theo quy tắc 1/3, đối xứng hoặc bố cục du lịch cân đối.',
          iconKey: 'crop'
        },
        {
          id: 'smooth_skin',
          category: 'portrait',
          title: 'Mịn Da Tự Nhiên',
          summary: 'Làm dịu khuyết điểm tạm thời và quầng mắt nhưng vẫn giữ nguyên cấu trúc da thật.',
          iconKey: 'userFocus'
        },
        {
          id: 'light_color',
          category: 'lighting',
          title: 'Ánh Sáng & Màu',
          summary: 'Cứu vùng tối, chỉnh cân bằng trắng và cân hài hòa màu sắc tự nhiên.',
          iconKey: 'sun'
        },
        {
          id: 'restore_color',
          category: 'lighting',
          title: 'Khôi Phục Màu',
          summary: 'Trả lại độ tươi và chiều sâu cho ảnh bị nhợt màu mà vẫn giữ tông da chuẩn.',
          iconKey: 'palette'
        },
        {
          id: 'background_boost',
          category: 'background',
          title: 'Tối Ưu Hậu Cảnh',
          summary: 'Làm sạch nền rối mắt và tách chủ thể nhẹ nhàng hợp với tiêu cự ống kính.',
          iconKey: 'aperture'
        },
        {
          id: 'replace_background',
          category: 'background',
          title: 'Thay Hậu Cảnh',
          summary: 'Đặt chủ thể nguyên vẹn vào bối cảnh studio, biển hoàng hôn hoặc đường phố khớp phối cảnh.',
          iconKey: 'imageSquare'
        },
        {
          id: 'upscale',
          category: 'advanced',
          title: 'Nâng Độ Nét 2K/4K',
          summary: 'Khôi phục độ sắc nét và xóa nhòe nén ảnh mà không tự vẽ lại đường nét khuôn mặt.',
          iconKey: 'arrowsOut'
        },
        {
          id: 'remove_object',
          category: 'advanced',
          title: 'Xóa Vật Thể',
          summary: 'Loại bỏ người qua đường, dây điện hoặc vật thừa và tái tạo nền tự nhiên.',
          iconKey: 'eraser'
        },
        {
          id: 'expand_frame',
          category: 'advanced',
          title: 'Mở Rộng Khung',
          summary: 'Mở rộng thêm bầu trời hoặc khoảng không xung quanh khi ảnh gốc chụp quá sát.',
          iconKey: 'frameCorners'
        }
      ]
    },
    workflowFaq: {
      workflowHeadline: 'Từ tấm ảnh chụp vội đến khung hình ưng ý chỉ trong vài giây.',
      steps: [
        {
          title: 'Mở camera trực tiếp',
          description: 'Chọn chế độ Pose với hơn 90 khung dáng, hoặc chụp thử 1 tấm ở chế độ AI Coach.',
          iconKey: 'camera'
        },
        {
          title: 'Căn dáng và bấm máy',
          description: 'Làm theo gợi ý tư thế, ánh sáng tức thì hoặc ghim ảnh mẫu ngay trên góc ống ngắm.',
          iconKey: 'compass'
        },
        {
          title: 'Hoàn thiện tại Darkroom',
          description: 'Áp 1 trong 21 công thức màu phim hoặc dọn sạch chi tiết thừa với 10 công cụ AI.',
          iconKey: 'sliders'
        }
      ],
      faqHeadline: 'Câu hỏi thường gặp',
      faqs: [
        {
          question: 'ShotCoach AI có làm thay đổi khuôn mặt hay tạo ảnh giả không?',
          answer:
            'Không. Khung Dáng AI và AI Coach hướng dẫn bạn tự chụp ra bức ảnh thật đẹp hơn ngay tại chỗ. Các công cụ Darkroom giữ nguyên danh tính, đường nét và kết cấu da tự nhiên.'
        },
        {
          question: 'Người khác cầm máy chụp hộ có dễ căn đúng khung không?',
          answer:
            'Có. Bạn chỉ cần bật khung dáng trực tiếp hoặc ghim ảnh mẫu AI Reference ở góc màn hình để người chụp hộ căn khớp và bấm máy.'
        },
        {
          question: 'Ứng dụng có sẵn bao nhiêu dáng chụp và công thức màu phim?',
          answer:
            'Kho dữ liệu gồm 15 bộ sưu tập dáng chụp với hơn 90 khung viền cho cá nhân, cặp đôi, quán cafe và du lịch, cùng 21 công thức màu phim và 10 công cụ Darkroom AI.'
        },
        {
          question: 'ShotCoach AI hỗ trợ những thiết bị nào?',
          answer:
            'Ứng dụng hoạt động trên iPhone và iPad (iOS 16.4 trở lên) qua App Store và các thiết bị Android qua Google Play.'
        }
      ]
    },
    qrModal: {
      title: 'Quét mã QR để tải ShotCoach AI',
      subtitle: 'Mở camera điện thoại quét trực tiếp để đi tới trang tải ứng dụng.',
      iosTitle: 'iPhone & iPad',
      iosStoreHint: 'Mở App Store',
      androidTitle: 'Android',
      androidStoreHint: 'Mở Google Play',
      closeLabel: 'Đóng hộp thoại QR'
    },
    mobileDock: {
      iosCta: 'Tải cho iOS',
      androidCta: 'Tải trên Android',
      otherPlatformLabel: 'Đổi hệ máy'
    },
    ctaFooter: {
      headline: 'Mang theo đạo diễn nhiếp ảnh bỏ túi trong mọi chuyến đi.',
      subtext: 'Tải miễn phí ShotCoach AI trên iOS và Android.',
      iosCta: 'Tải cho iOS',
      androidCta: 'Tải trên Android',
      scanQrCta: 'Quét mã QR',
      compatibility: 'Hỗ trợ iOS 16.4+ và Android',
      navTitle: 'Tính năng',
      legalTitle: 'Pháp lý & Hỗ trợ',
      privacyIos: 'Chính sách bảo mật (iOS)',
      privacyAndroid: 'Chính sách bảo mật (Android)',
      terms: 'Điều khoản sử dụng',
      contactLabel: 'Hỗ trợ',
      copyright: 'ShotCoach AI. Mọi quyền được bảo lưu.'
    }
  }
};
