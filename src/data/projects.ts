export interface ProjectImage {
  /** Path under public/. Sibling .avif and .webp files are used when present. */
  src: string;
  /** Intrinsic size of the file, so the layout never shifts. */
  width: number;
  height: number;
  alt?: string;
  /** CSS object-position for the full-bleed crop. */
  position?: string;
  /** 'screen' insets a UI screenshot at the top of the card. Default: full-bleed. */
  framing?: 'screen';
  /** Shown as a tiny caption in the details panel. */
  credit?: string;
}

export interface Project {
  id: string;
  title: string;
  /** Mono tag shown on the card. */
  tag: string;
  /** Short line under the title on the card. */
  summary: string;
  /** One-line problem statement for the details panel. */
  problem: string;
  /** Key result for the details panel. `value` is shown large. */
  metric: { value: string; label: string };
  stack: string[];
  patents?: string[];
  /** Extra context line (e.g. awards). */
  note?: string;
  /** 'portrait': text on the left, full-height image on the right (stacked on mobile). */
  layout?: 'portrait';
  /** Shows a "TEAM PROJECT" tag on the card. */
  team?: boolean;
  /**
   * Card image. Until the file exists, the card shows a neutral
   * "PHOTO: <NAME>" slot (checked at build time), so missing photos are obvious.
   */
  image?: ProjectImage;
  /** Muted loop shown instead of `image`, which becomes its poster. */
  video?: { webm: string; mp4: string; label: string };
  /** Second image, shown inside the details panel. */
  panelImage?: ProjectImage;
  /** PLACEHOLDER: no project URLs supplied yet. `null` hides the link. */
  href: string | null;
}

export const projects: Project[] = [
  {
    id: 'terrain-scout',
    image: {
      src: '/images/projects/terrain-scout.jpg',
      width: 1200,
      height: 900,
      position: '55% 60%',
      alt: 'Terrain Scout, a six-wheeled rover with exposed wiring and ultrasonic sensors, on grass',
    },
    title: 'Terrain Scout',
    tag: 'AUTONOMOUS ROBOTICS / PATENTED',
    summary: 'Autonomous rover with multi-sensor fusion and closed-loop control.',
    problem: 'Autonomous navigation built on multi-sensor fusion and onboard vision.',
    metric: { value: '92%', label: 'navigation accuracy' },
    stack: ['Sensor fusion', 'OpenCV', 'YOLO', 'Embedded C', 'Motor drivers', 'RF', 'Closed-loop control'],
    patents: ['Design Patent 411148-001', 'Utility Patent 202541073102'],
    note: 'Built in first year · 1st place, NIT Trichy',
    href: null,
  },
  {
    id: 'namo-rover',
    image: {
      src: '/images/projects/namo-rover.png',
      width: 767,
      height: 595,
      position: '50% 10%',
      alt: 'NAMO Rover, a wheeled rover with a red robotic arm on its deck, on a lawn',
    },
    title: 'NAMO Rover',
    tag: 'ROBOTICS / LIDAR SLAM',
    summary: 'LiDAR SLAM on Jetson Nano with a long-range wireless telemetry link.',
    problem: 'Mapping and path planning with LiDAR SLAM on embedded compute.',
    metric: { value: '+25%', label: 'path-planning efficiency' },
    stack: ['LiDAR', 'SLAM', 'Jetson Nano', 'Wireless telemetry (>1 km)'],
    href: null,
  },
  {
    id: 'prf-decoder',
    image: { src: '/images/projects/prf-decoder.jpg', width: 1600, height: 1000 },
    // Rendered by scripts/render-prf-decoder.mjs.
    video: {
      webm: '/images/projects/prf-decoder.webm',
      mp4: '/images/projects/prf-decoder.mp4',
      label: 'Illustration: an oscilloscope trace of a pulse train, with the pulse interval measured and decoded to a PRF',
    },
    title: 'Laser Source PRF Decoder',
    tag: 'ANALOG / DIGITAL DESIGN',
    summary: 'Low-noise analog and digital circuits with low-latency pulse decoding.',
    problem: 'Decoding laser pulse repetition frequency with low noise and low latency.',
    metric: { value: '20%', label: 'lower power draw' },
    stack: ['Low-noise analog', 'Digital logic', 'Pulse decoding'],
    href: null,
  },
  {
    id: 'drishti-guide',
    image: {
      src: '/images/projects/drishti-guide.jpeg',
      width: 609,
      height: 812,
      position: '50% 50%',
      alt: 'Drishti Guide being worn: camera glasses wired to a sensor-equipped cane',
      credit: 'Photo: Avishkar Jaiswal',
    },
    title: 'Drishti Guide',
    team: true,
    layout: 'portrait',
    tag: 'IOT / ASSISTIVE TECH',
    summary: 'Assistive navigation and safety device with ML-assisted sensor fusion.',
    problem: 'Assistive navigation and safety through ML-assisted sensor fusion.',
    metric: { value: '98%', label: 'obstacle-detection accuracy' },
    stack: ['Raspberry Pi', 'ESP32', 'GPS / IMU', 'ML sensor fusion'],
    href: null,
  },
  {
    id: 'sparc',
    image: {
      src: '/images/projects/sparc.png',
      width: 638,
      height: 676,
      position: '60% 55%',
      alt: 'SPARC prototype on a table: Raspberry Pi, small display and wearable headset',
    },
    title: 'SPARC',
    tag: 'EDGE AI / ASSISTIVE TECH',
    summary: 'Smart Perception Assistive Reality Companion: on-device sign-language recognition.',
    problem: 'Recognising Indian and American Sign Language from hand landmarks on a wearable.',
    metric: { value: 'Zero', label: 'cloud dependency, fully on-device' },
    stack: ['Keras', 'TensorFlow', 'scikit-learn', 'Computer vision', 'Text-to-speech'],
    note: 'Emotion detection · hardware fallback',
    href: null,
  },
  {
    id: 'trident',
    image: {
      src: '/images/projects/trident.png',
      width: 1386,
      height: 740,
      framing: 'screen',
      alt: 'Trident operations dashboard: request counts, SOS request table and ROV status',
    },
    panelImage: {
      src: '/images/projects/trident-analytics.png',
      width: 1386,
      height: 740,
      alt: 'Trident analytics: emergency type, status and priority charts',
    },
    title: 'Trident',
    tag: 'AI / DISASTER RESPONSE',
    summary: 'Wearable alerts, a command dashboard and a remote-operated vehicle for flood rescue.',
    problem: 'Prioritising rescue allocation with ML, weather forecasting and flood-risk mapping.',
    metric: { value: 'LSTM', label: 'weather forecasting + geospatial flood risk zones' },
    stack: ['Python', 'ML priority classification', 'LSTM', 'Geospatial mapping'],
    href: null,
  },
];
