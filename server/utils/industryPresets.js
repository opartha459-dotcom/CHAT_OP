const DEFAULT_UNITS = ['PCS', 'KG', 'GM', 'LTR', 'ML', 'MTR', 'BOX', 'DOZEN', 'SET', 'PACK'];

const INDUSTRY_PRESETS = {
  'Retail Shop': {
    categories: ['Groceries', 'Beverages', 'Personal Care', 'Household', 'Snacks', 'General'],
    units: ['PCS', 'PACK', 'BOX', 'KG', 'GM', 'LTR'],
    defaultTemplate: 'retail',
    defaultGstRate: 18
  },
  'Wholesale Business': {
    categories: ['Bulk Goods', 'Cartons', 'Raw Material', 'Packaging', 'General'],
    units: ['BOX', 'DOZEN', 'KG', 'PCS', 'SET', 'PACK'],
    defaultTemplate: 'wholesale',
    defaultGstRate: 18
  },
  'Grocery Store': {
    categories: ['Grains & Pulses', 'Dairy', 'Vegetables', 'Spices', 'Beverages', 'Snacks'],
    units: ['KG', 'GM', 'LTR', 'ML', 'PACK', 'PCS'],
    defaultTemplate: 'retail',
    defaultGstRate: 5
  },
  'Clothing and Garments': {
    categories: ['Menswear', 'Womenswear', 'Kids', 'Footwear', 'Accessories'],
    units: ['PCS', 'SET', 'BOX', 'DOZEN'],
    defaultTemplate: 'retail',
    defaultGstRate: 12
  },
  'Electronics Shop': {
    categories: ['Appliances', 'Audio', 'Computing', 'Cables & Accessories', 'Repairs'],
    units: ['PCS', 'SET', 'BOX'],
    defaultTemplate: 'gst_tax',
    defaultGstRate: 18
  },
  'Mobile Shop': {
    categories: ['Smartphones', 'Chargers & Cables', 'Cases & Glass', 'Earphones', 'Repair Service'],
    units: ['PCS', 'BOX', 'SET'],
    defaultTemplate: 'gst_tax',
    defaultGstRate: 18
  },
  Pharmacy: {
    categories: ['Tablets & Capsules', 'Syrups', 'Injections', 'Surgical', 'Wellness'],
    units: ['PACK', 'BOX', 'PCS', 'ML'],
    defaultTemplate: 'retail',
    defaultGstRate: 12
  },
  'Hardware Store': {
    categories: ['Tools', 'Plumbing', 'Electrical', 'Paints', 'Fasteners'],
    units: ['PCS', 'KG', 'MTR', 'BOX', 'LTR', 'SET'],
    defaultTemplate: 'wholesale',
    defaultGstRate: 18
  },
  'Restaurant / Food Business': {
    categories: ['Starters', 'Main Course', 'Beverages', 'Desserts', 'Combos', 'Takeaway'],
    units: ['PCS', 'PACK', 'SET', 'GM', 'ML'],
    defaultTemplate: 'retail',
    defaultGstRate: 5
  },
  'Computer Training Centre': {
    categories: ['Courses', 'Certifications', 'Workshops', 'Study Material', 'Registration'],
    units: ['SET', 'PCS', 'PACK'],
    defaultTemplate: 'service',
    defaultGstRate: 18
  },
  'Educational Institute': {
    categories: ['Tuition Fees', 'Books & Material', 'Exam Fees', 'Workshops', 'Uniforms'],
    units: ['SET', 'PCS', 'PACK'],
    defaultTemplate: 'bill_of_supply',
    defaultGstRate: 0
  },
  'Service Provider': {
    categories: ['Consulting', 'Maintenance', 'Installation', 'Support', 'Custom Work'],
    units: ['PCS', 'SET'],
    defaultTemplate: 'service',
    defaultGstRate: 18
  },
  'Freelancing / Consultancy': {
    categories: ['Design', 'Development', 'Marketing', 'Advisory', 'Retainer'],
    units: ['PCS', 'SET'],
    defaultTemplate: 'corporate',
    defaultGstRate: 18
  },
  Manufacturing: {
    categories: ['Finished Goods', 'Raw Materials', 'Components', 'Scrap', 'Packaging'],
    units: ['KG', 'MTR', 'PCS', 'BOX', 'LTR', 'SET'],
    defaultTemplate: 'gst_tax',
    defaultGstRate: 18
  },
  Other: {
    categories: ['Products', 'Services', 'General'],
    units: DEFAULT_UNITS,
    defaultTemplate: 'gst_tax',
    defaultGstRate: 18
  }
};

module.exports = {
  DEFAULT_UNITS,
  INDUSTRY_PRESETS
};
