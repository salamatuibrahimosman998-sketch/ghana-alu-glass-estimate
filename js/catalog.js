(function (root) {
  'use strict';

  /**
   * Starter catalog of common Ghanaian aluminium, glass, stainless steel,
   * balustrade, and shower cubicle materials.
   * Default prices start at 0 pesewas (GH₵ 0.00) so you can enter your own
   * current supplier prices in the Catalog tab.
   */
  var CATEGORIES = [
    'Aluminium Profiles',
    'Glass & Mirror',
    'Window & Door Hardware',
    'Shower Cubicle & Cruiser',
    'Steel & Stainless Steel',
    'Seals & Consumables'
  ];

  var STARTER_CATALOG = [
    // Aluminium Profiles
    { id: 'alu-frame', category: 'Aluminium Profiles', name: 'Aluminium Frame Profile', spec: 'Standard sliding frame', unit: 'lengths', pricingMode: 'length', lengthMode: 'perimeter', useDimensions: true, defaultWastage: 10, unitPricePesewas: 0 },
    { id: 'alu-sash', category: 'Aluminium Profiles', name: 'Aluminium Sash Profile', spec: 'Sliding sash / stile', unit: 'lengths', pricingMode: 'length', lengthMode: 'perimeter', useDimensions: true, defaultWastage: 10, unitPricePesewas: 0 },
    { id: 'alu-track', category: 'Aluminium Profiles', name: 'Aluminium Sliding Track', spec: '2-track / 3-track rail', unit: 'lengths', pricingMode: 'length', lengthMode: 'width', useDimensions: true, defaultWastage: 5, unitPricePesewas: 0 },
    { id: 'alu-interlock', category: 'Aluminium Profiles', name: 'Aluminium Interlock Profile', spec: 'Vertical interlock', unit: 'lengths', pricingMode: 'length', lengthMode: 'height', useDimensions: true, defaultWastage: 5, unitPricePesewas: 0 },
    { id: 'alu-u-channel', category: 'Aluminium Profiles', name: 'Aluminium U-Channel', spec: 'For fixed glass / shower', unit: 'lengths', pricingMode: 'length', lengthMode: 'width', useDimensions: true, defaultWastage: 5, unitPricePesewas: 0 },
    { id: 'alu-net-frame', category: 'Aluminium Profiles', name: 'Mosquito Net Frame Profile', spec: 'Sliding mesh frame', unit: 'lengths', pricingMode: 'length', lengthMode: 'perimeter', useDimensions: true, defaultWastage: 10, unitPricePesewas: 0 },
    { id: 'alu-mesh', category: 'Aluminium Profiles', name: 'Mosquito Net Mesh', spec: 'Fibreglass / aluminium mesh', unit: 'm²', pricingMode: 'area', useDimensions: true, defaultWastage: 5, unitPricePesewas: 0 },

    // Glass & Mirror
    { id: 'gl-clear-5', category: 'Glass & Mirror', name: 'Clear Glass', spec: '5mm float glass', unit: 'panels', pricingMode: 'area', useDimensions: true, defaultWastage: 5, unitPricePesewas: 0 },
    { id: 'gl-clear-6', category: 'Glass & Mirror', name: 'Clear Glass', spec: '6mm float glass', unit: 'panels', pricingMode: 'area', useDimensions: true, defaultWastage: 5, unitPricePesewas: 0 },
    { id: 'gl-tinted', category: 'Glass & Mirror', name: 'Tinted Glass', spec: 'Bronze / grey / green / blue', unit: 'panels', pricingMode: 'area', useDimensions: true, defaultWastage: 5, unitPricePesewas: 0 },
    { id: 'gl-frosted', category: 'Glass & Mirror', name: 'Frosted / Acid-Etched Glass', spec: 'Privacy glass', unit: 'panels', pricingMode: 'area', useDimensions: true, defaultWastage: 5, unitPricePesewas: 0 },
    { id: 'gl-reflective', category: 'Glass & Mirror', name: 'Reflective Glass', spec: 'One-way solar reflective', unit: 'panels', pricingMode: 'area', useDimensions: true, defaultWastage: 5, unitPricePesewas: 0 },
    { id: 'gl-temp-5', category: 'Glass & Mirror', name: '5mm Tempered Glass', spec: 'Toughened safety glass', unit: 'panels', pricingMode: 'area', useDimensions: true, defaultWastage: 0, unitPricePesewas: 0 },
    { id: 'gl-temp-6', category: 'Glass & Mirror', name: '6mm Tempered Glass', spec: 'Toughened safety glass', unit: 'panels', pricingMode: 'area', useDimensions: true, defaultWastage: 0, unitPricePesewas: 0 },
    { id: 'gl-temp-8', category: 'Glass & Mirror', name: '8mm Tempered Glass', spec: 'Toughened shower / partition', unit: 'panels', pricingMode: 'area', useDimensions: true, defaultWastage: 0, unitPricePesewas: 0 },
    { id: 'gl-temp-10', category: 'Glass & Mirror', name: '10mm Tempered Glass', spec: 'Heavy toughened shower / balustrade', unit: 'panels', pricingMode: 'area', useDimensions: true, defaultWastage: 0, unitPricePesewas: 0 },
    { id: 'gl-temp-12', category: 'Glass & Mirror', name: '12mm Tempered Glass', spec: 'Structural toughened glass', unit: 'panels', pricingMode: 'area', useDimensions: true, defaultWastage: 0, unitPricePesewas: 0 },
    { id: 'gl-mirror', category: 'Glass & Mirror', name: 'Mirror', spec: '4mm / 5mm silver mirror', unit: 'panels', pricingMode: 'area', useDimensions: true, defaultWastage: 5, unitPricePesewas: 0 },
    { id: 'gl-laminated', category: 'Glass & Mirror', name: 'Laminated Safety Glass', spec: 'Double-layer PVB', unit: 'panels', pricingMode: 'area', useDimensions: true, defaultWastage: 0, unitPricePesewas: 0 },

    // Window & Door Hardware
    { id: 'hw-rollers', category: 'Window & Door Hardware', name: 'Sliding Rollers', spec: 'Heavy duty double/single wheel', unit: 'pcs', pricingMode: 'piece', useDimensions: false, defaultWastage: 0, unitPricePesewas: 0 },
    { id: 'hw-lock', category: 'Window & Door Hardware', name: 'Sliding Window Lock', spec: 'Crescent / hook lock', unit: 'pcs', pricingMode: 'piece', useDimensions: false, defaultWastage: 0, unitPricePesewas: 0 },
    { id: 'hw-door-lock', category: 'Window & Door Hardware', name: 'Sliding Door Lock & Handle', spec: 'Keyed handle set', unit: 'sets', pricingMode: 'piece', useDimensions: false, defaultWastage: 0, unitPricePesewas: 0 },
    { id: 'hw-handle', category: 'Window & Door Hardware', name: 'Window / Door Handle', spec: 'D-handle / flush pull', unit: 'pcs', pricingMode: 'piece', useDimensions: false, defaultWastage: 0, unitPricePesewas: 0 },
    { id: 'hw-hinges', category: 'Window & Door Hardware', name: 'Casement Hinges', spec: 'Friction stay / butt hinge', unit: 'pairs', pricingMode: 'piece', useDimensions: false, defaultWastage: 0, unitPricePesewas: 0 },
    { id: 'hw-corner-cleat', category: 'Window & Door Hardware', name: 'Corner Cleats & Brackets', spec: 'Aluminium assembly angle', unit: 'pcs', pricingMode: 'piece', useDimensions: false, defaultWastage: 0, unitPricePesewas: 0 },

    // Shower Cubicle & Cruiser
    { id: 'sh-hinge', category: 'Shower Cubicle & Cruiser', name: 'Shower Door Hinges', spec: 'Stainless steel wall-to-glass / glass-to-glass', unit: 'pcs', pricingMode: 'piece', useDimensions: false, defaultWastage: 0, unitPricePesewas: 0 },
    { id: 'sh-handle', category: 'Shower Cubicle & Cruiser', name: 'Shower Knob / Towel Bar Handle', spec: 'Stainless steel', unit: 'pcs', pricingMode: 'piece', useDimensions: false, defaultWastage: 0, unitPricePesewas: 0 },
    { id: 'sh-cruiser-kit', category: 'Shower Cubicle & Cruiser', name: 'Sliding Shower Cruiser Rail & Rollers', spec: 'Top track + clamps + stoppers', unit: 'sets', pricingMode: 'piece', useDimensions: false, defaultWastage: 0, unitPricePesewas: 0 },
    { id: 'sh-clamp', category: 'Shower Cubicle & Cruiser', name: 'Glass Clamp (Fixed Panel)', spec: 'Wall / floor stainless clamp', unit: 'pcs', pricingMode: 'piece', useDimensions: false, defaultWastage: 0, unitPricePesewas: 0 },
    { id: 'sh-support-bar', category: 'Shower Cubicle & Cruiser', name: 'Stabilizer Support Bar', spec: 'Stainless steel wall-to-glass', unit: 'pcs', pricingMode: 'piece', useDimensions: false, defaultWastage: 0, unitPricePesewas: 0 },
    { id: 'sh-water-seal', category: 'Shower Cubicle & Cruiser', name: 'Shower Magnetic / Water Strip Seal', spec: 'PVC drip & bottom sweep', unit: 'lengths', pricingMode: 'piece', useDimensions: false, defaultWastage: 0, unitPricePesewas: 0 },

    // Steel & Stainless Steel
    { id: 'ss-handrail', category: 'Steel & Stainless Steel', name: 'Stainless Steel Handrail Pipe', spec: '50.8mm (2") Grade 304/201', unit: 'lengths', pricingMode: 'length', lengthMode: 'width', useDimensions: true, defaultWastage: 10, unitPricePesewas: 0 },
    { id: 'ss-post', category: 'Steel & Stainless Steel', name: 'Stainless Steel Baluster / Post', spec: '38mm / 50mm upright post', unit: 'pcs', pricingMode: 'piece', useDimensions: false, defaultWastage: 0, unitPricePesewas: 0 },
    { id: 'ss-mid-pipe', category: 'Steel & Stainless Steel', name: 'Stainless Steel Cross Pipe', spec: '16mm / 19mm / 25mm horizontal bar', unit: 'lengths', pricingMode: 'length', lengthMode: 'width', useDimensions: true, defaultWastage: 10, unitPricePesewas: 0 },
    { id: 'ss-flange', category: 'Steel & Stainless Steel', name: 'Base Flange & Cover Plate', spec: 'Stainless steel floor plate', unit: 'pcs', pricingMode: 'piece', useDimensions: false, defaultWastage: 0, unitPricePesewas: 0 },
    { id: 'ss-elbow', category: 'Steel & Stainless Steel', name: 'Stainless Steel Elbow / Bend', spec: '90° / adjustable angle connector', unit: 'pcs', pricingMode: 'piece', useDimensions: false, defaultWastage: 0, unitPricePesewas: 0 },
    { id: 'ss-bracket', category: 'Steel & Stainless Steel', name: 'Handrail Wall / Saddle Bracket', spec: 'Stainless steel bracket', unit: 'pcs', pricingMode: 'piece', useDimensions: false, defaultWastage: 0, unitPricePesewas: 0 },
    { id: 'ss-spigot', category: 'Steel & Stainless Steel', name: 'Glass Balustrade Spigot', spec: 'Floor-mount stainless spigot', unit: 'pcs', pricingMode: 'piece', useDimensions: false, defaultWastage: 0, unitPricePesewas: 0 },
    { id: 'ss-mild-steel', category: 'Steel & Stainless Steel', name: 'Mild Steel Pipe / Square Tube', spec: 'For steel balustrade & frames', unit: 'lengths', pricingMode: 'piece', useDimensions: false, defaultWastage: 10, unitPricePesewas: 0 },
    { id: 'ss-welding-rods', category: 'Steel & Stainless Steel', name: 'Welding Rods / Electrodes', spec: 'Stainless / mild steel pack', unit: 'packs', pricingMode: 'piece', useDimensions: false, defaultWastage: 0, unitPricePesewas: 0 },
    { id: 'ss-cutting-disc', category: 'Steel & Stainless Steel', name: 'Cutting & Flap Grinding Discs', spec: '4.5" metal/inox discs', unit: 'pcs', pricingMode: 'piece', useDimensions: false, defaultWastage: 0, unitPricePesewas: 0 },

    // Seals & Consumables
    { id: 'cs-rubber-seal', category: 'Seals & Consumables', name: 'Rubber Seals & Gaskets', spec: 'Glazing wedge / wool pile', unit: 'rolls', pricingMode: 'piece', useDimensions: false, defaultWastage: 5, unitPricePesewas: 0 },
    { id: 'cs-silicone', category: 'Seals & Consumables', name: 'Silicone Sealant', spec: 'Clear / black / white neutral', unit: 'tubes', pricingMode: 'piece', useDimensions: false, defaultWastage: 0, unitPricePesewas: 0 },
    { id: 'cs-screws', category: 'Seals & Consumables', name: 'Screws & Rawl Plugs', spec: 'Self-tapping / stainless anchors', unit: 'packs', pricingMode: 'piece', useDimensions: false, defaultWastage: 0, unitPricePesewas: 0 },
    { id: 'cs-foam', category: 'Seals & Consumables', name: 'PU Expanding Foam', spec: 'Gap filler', unit: 'cans', pricingMode: 'piece', useDimensions: false, defaultWastage: 0, unitPricePesewas: 0 },
    { id: 'cs-paint', category: 'Seals & Consumables', name: 'Anti-Rust Primer & Paint', spec: 'For mild steel railings', unit: 'litres', pricingMode: 'piece', useDimensions: false, defaultWastage: 0, unitPricePesewas: 0 },
    { id: 'cs-polish', category: 'Seals & Consumables', name: 'Stainless Polishing Paste / Compound', spec: 'Weld finishing', unit: 'pcs', pricingMode: 'piece', useDimensions: false, defaultWastage: 0, unitPricePesewas: 0 }
  ];

  root.CatalogDefaults = {
    CATEGORIES: CATEGORIES,
    STARTER_CATALOG: STARTER_CATALOG
  };
})(typeof self !== 'undefined' ? self : this);
