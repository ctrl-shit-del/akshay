export interface CapabilityDomain {
  id: string;
  /** Reference designator printed on the chip, e.g. "U1". */
  ref: string;
  title: string;
  /** Mono sub-line under the domain name. */
  sub: string;
  /** Rendered as pins: first half on the left, the rest on the right. */
  tools: string[];
  usedIn: string[];
  /** Desktop tree: test-point labels on the chip's branch traces. "\n" breaks a line. */
  leaves: string[];
}

export const capabilities: CapabilityDomain[] = [
  {
    id: 'hardware',
    ref: 'U1',
    title: 'Hardware',
    sub: 'Analog · Digital · PCB',
    tools: [
      'Analog circuit design',
      'Digital circuit design',
      'KiCad PCB',
      'Cadence Virtuoso',
      'Proteus SPICE',
      'MATLAB',
      'Oscilloscope',
      'Logic analyzer',
    ],
    usedIn: ['DRDO', 'Laser PRF Decoder', 'Namo Nirvana'],
    leaves: ['DRDO', 'Laser PRF Decoder'],
  },
  {
    id: 'vlsi',
    ref: 'U2',
    title: 'Digital / VLSI',
    sub: 'RTL · Timing · CMOS',
    tools: ['Verilog HDL', 'RTL design', 'FSM design', 'Timing analysis', 'CMOS fundamentals'],
    usedIn: ['Coursework, Digital Design & VLSI'],
    leaves: ['Digital Design & VLSI\n(coursework)'],
  },
  {
    id: 'embedded',
    ref: 'U3',
    title: 'Embedded & Robotics',
    sub: 'Firmware · Control · Protocols',
    tools: [
      'Embedded C/C++',
      'STM32',
      'ESP32',
      'ARM Cortex',
      'Raspberry Pi',
      'Jetson Nano',
      'FreeRTOS',
      'UART/SPI/I2C/CAN',
      'LoRa/RF',
      'PLC',
    ],
    usedIn: ['Terrain Scout', 'NAMO Rover', 'Namo Nirvana', 'National Plastic India'],
    leaves: ['Terrain Scout', 'NAMO Rover', 'National Plastic'],
  },
  {
    id: 'ai',
    ref: 'U4',
    title: 'AI & Software',
    sub: 'Vision · Learning · Forecasting',
    tools: ['Python', 'TensorFlow/Keras', 'scikit-learn', 'OpenCV', 'YOLO', 'MediaPipe', 'LSTM', 'REST/WebSocket'],
    usedIn: ['SPARC', 'Trident', 'Drishti Guide'],
    leaves: ['SPARC', 'Trident', 'Drishti Guide'],
  },
  {
    id: 'product',
    ref: 'U5',
    title: 'Product & Analytics',
    sub: 'Data · Process · Delivery',
    tools: ['SQL', 'Excel/Sheets', 'Tableau', 'Mixpanel', 'Jira', 'Figma', 'Agile/Scrum', 'Lean Six Sigma'],
    usedIn: ['DRDO validation SOPs', 'Namo Nirvana team coordination'],
    leaves: ['DRDO SOPs', 'Namo Nirvana'],
  },
];
