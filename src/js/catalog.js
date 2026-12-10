export const FINISH_OPTIONS = {
  black: {
    id: 'black',
    label: 'Obsidian Qora',
    shortLabel: 'Qora',
    hex: '#18181B',
    pbrColor: 0x1a1a1d,
    metalColor: 0x141416,
    stoneColor: 0x222226,
  },
  white: {
    id: 'white',
    label: "Bo'r Oq",
    shortLabel: 'Oq',
    hex: '#F4F4F5',
    pbrColor: 0xf1f1ee,
    metalColor: 0x27272a,
    stoneColor: 0xe6e5e0,
  },
  gray: {
    id: 'gray',
    label: 'Titan Kulrang',
    shortLabel: 'Kulrang',
    hex: '#71717A',
    pbrColor: 0x6b6c72,
    metalColor: 0x3f3f46,
    stoneColor: 0x76787e,
  },
};

export const PRODUCTS = [
  {
    id: 'vektor-sofa',
    modelType: 'sofa',
    name: 'Vektor L-Divan',
    category: 'Divanlar',
    price: 8900000,
    dimensions: '285 × 165 × 76 sm',
    material: "Bukle mato · Qora po'lat",
    defaultFinish: 'black',
    availableFinishes: ['black', 'gray', 'white'],
    image: '/src/assets/images/product_sofa_obsidian_1796895796726.jpg',
    tag: 'Flagman model',
    description:
      "Past profilli modulli L-divan. Zich bukle mato, mustahkam po'lat oyoqlar va ergonomik yostiqlar bilan zamonaviy mehmonxona uchun yaratilgan.",
  },
  {
    id: 'solis-kreslo',
    modelType: 'armchair',
    name: 'Solis Kreslo',
    category: 'Kreslolar',
    price: 3450000,
    dimensions: '82 × 86 × 78 sm',
    material: "Jun bukle · Quvurli po'lat",
    defaultFinish: 'white',
    availableFinishes: ['white', 'black', 'gray'],
    image: '/src/assets/images/product_chair_chalk_1796895796308.jpg',
    tag: 'Yangi kolleksiya',
    description:
      "Haykaltaroshlik shaklidagi zamonaviy kreslo. Yumshoq bo'r oq bukle qoplamasi va uzluksiz mat qora metall karkasi bilan ajralib turadi.",
  },
  {
    id: 'monolit-stol',
    modelType: 'coffee-table',
    name: 'Monolit Jurnal Stoli',
    category: 'Stollar',
    price: 2800000,
    dimensions: '130 × 75 × 38 sm',
    material: "Slanets tosh · Anodlangan po'lat",
    defaultFinish: 'gray',
    availableFinishes: ['gray', 'black', 'white'],
    image: '/src/assets/images/product_table_slate_1796895795918.jpg',
    tag: 'Tabiiy tosh',
    description:
      "Tutunli kulrang tosh yuzasi va geometrik qora metall asosga ega me'moriy jurnal stoli. Qattiq va tirnalishga chidamli yuza.",
  },
  {
    id: 'forma-stul',
    modelType: 'dining-chair',
    name: 'Forma Ovqatlanish Stuli',
    category: 'Kreslolar',
    price: 1250000,
    dimensions: '52 × 54 × 79 sm',
    material: "Kulrang shumtol · Po'lat",
    defaultFinish: 'gray',
    availableFinishes: ['gray', 'black', 'white'],
    image: '/src/assets/images/product_dining_charcoal_1796895797949.jpg',
    tag: "Ko'p sotilgan",
    description:
      "Egri shakldagi tabiiy yog'och suyanchig'i va ingichka po'lat oyoqlariga ega minimalist stul. Oshxona va muzokara xonalari uchun ideal.",
  },
  {
    id: 'liniya-chiroq',
    modelType: 'floor-lamp',
    name: 'Liniya Tor Sher Chiroq',
    category: 'Yoritgichlar',
    price: 1950000,
    dimensions: '32 × 24 × 168 sm',
    material: 'Titan asos · Mat alyuminiy',
    defaultFinish: 'black',
    availableFinishes: ['black', 'gray', 'white'],
    image: '/src/assets/images/product_lamp_monolith_1796895796421.jpg',
    tag: 'LED Diffuzor',
    description:
      "Og'ir cho'tkalangan titan taglik va mat qora ramka ichidagi yumshoq oq nur taratuvchi vertikal zamonaviy pol yoritgichi.",
  },
  {
    id: 'krono-konsol',
    modelType: 'console',
    name: 'Krono Minimalist Konsol',
    category: 'Shkaflar',
    price: 5600000,
    dimensions: '200 × 46 × 68 sm',
    material: "Relyef MDF · Tosh yuza · Po'lat",
    defaultFinish: 'black',
    availableFinishes: ['black', 'white', 'gray'],
    image: '', // Rendered crisply via 3D studio snapshot on init
    tag: '4 eshikli tizim',
    description:
      "Vertikal relyefli eshiklar, yashirin soyali taglik va tabiiy tosh ustki qoplamali zamonaviy televizor va mehmonxona konsoli.",
  },
];

export function formatPriceUZS(amount) {
  return `${amount.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} so'm`;
}
