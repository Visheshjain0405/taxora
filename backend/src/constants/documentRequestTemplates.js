export const DOCUMENT_REQUEST_TEMPLATE_GROUPS = [
  {
    group: 'Income Tax',
    templates: [
      { key: 'FORM_16', title: 'Form 16', category: 'FORM_16', supportsFy: true, defaultDescription: 'Salary TDS certificate (Part A & Part B) issued by employer.' },
      { key: 'FORM_16A', title: 'Form 16A', category: 'FORM_16', supportsFy: true, defaultDescription: 'Non-salary TDS certificate for interest, professional fees, or rent.' },
      { key: 'AIS', title: 'Annual Information Statement (AIS)', category: 'ITR', supportsFy: true, defaultDescription: 'AIS PDF/JSON downloaded from the Income Tax e-filing portal.' },
      { key: 'TIS', title: 'Taxpayer Information Summary (TIS)', category: 'ITR', supportsFy: true, defaultDescription: 'TIS summary downloaded from the Income Tax e-filing portal.' },
      { key: 'PREVIOUS_ITR', title: 'Previous Year ITR', category: 'ITR', supportsFy: true, defaultDescription: 'Filed ITR-V acknowledgement and computation of previous financial year.' },
      { key: 'CAPITAL_GAINS_STATEMENT', title: 'Capital Gains Statement', category: 'ITR', supportsFy: true, defaultDescription: 'Realized capital gains report from broker or depository.' },
    ],
  },
  {
    group: 'Banking',
    templates: [
      { key: 'BANK_STATEMENT', title: 'Bank Statement', category: 'FINANCIAL_STATEMENT', supportsFy: true, defaultDescription: 'Complete bank account statement for the requested financial year.' },
      { key: 'INTEREST_CERTIFICATE', title: 'Interest Certificate', category: 'FINANCIAL_STATEMENT', supportsFy: true, defaultDescription: 'Savings/FD interest certificate from your bank.' },
      { key: 'LOAN_INTEREST_CERTIFICATE', title: 'Loan Interest Certificate', category: 'FINANCIAL_STATEMENT', supportsFy: true, defaultDescription: 'Home or business loan principal and interest repayment certificate.' },
    ],
  },
  {
    group: 'Investments',
    templates: [
      { key: 'MUTUAL_FUND_STATEMENT', title: 'Mutual Fund Statement', category: 'FINANCIAL_STATEMENT', supportsFy: true, defaultDescription: 'Consolidated mutual fund capital gains / CAS statement.' },
      { key: 'SHARE_TRADING_STATEMENT', title: 'Share Trading Statement', category: 'FINANCIAL_STATEMENT', supportsFy: true, defaultDescription: 'Annual equity/F&O P&L and holding statement.' },
      { key: 'INVESTMENT_PROOF', title: 'Investment Proof (80C / 80D)', category: 'ITR', supportsFy: true, defaultDescription: 'LIC, PPF, ELSS, NPS, or medical insurance premium receipts.' },
    ],
  },
  {
    group: 'GST',
    templates: [
      { key: 'GSTR_1', title: 'GSTR-1', category: 'GST_RETURN', supportsFy: true, defaultDescription: 'Outward supplies return data or filed GSTR-1 summary.' },
      { key: 'GSTR_3B', title: 'GSTR-3B', category: 'GST_RETURN', supportsFy: true, defaultDescription: 'Monthly/quarterly GSTR-3B summary return.' },
      { key: 'GST_CERTIFICATE', title: 'GST Registration Certificate', category: 'GST_RETURN', supportsFy: false, defaultDescription: 'Valid GST REG-06 registration certificate.' },
    ],
  },
  {
    group: 'Business',
    templates: [
      { key: 'SALES_REPORT', title: 'Sales Report', category: 'FINANCIAL_STATEMENT', supportsFy: true, defaultDescription: 'Itemized or party-wise sales register for the period.' },
      { key: 'PURCHASE_REPORT', title: 'Purchase Report', category: 'FINANCIAL_STATEMENT', supportsFy: true, defaultDescription: 'Itemized or party-wise purchase register with GST details.' },
      { key: 'EXPENSE_DETAILS', title: 'Expense Details', category: 'FINANCIAL_STATEMENT', supportsFy: true, defaultDescription: 'Summary of business operating expenses and supporting bills.' },
      { key: 'BALANCE_SHEET', title: 'Balance Sheet', category: 'BALANCE_SHEET', supportsFy: true, defaultDescription: 'Signed or draft Balance Sheet as at 31st March.' },
      { key: 'PROFIT_AND_LOSS', title: 'Profit and Loss Statement', category: 'FINANCIAL_STATEMENT', supportsFy: true, defaultDescription: 'Statement of Profit & Loss for the financial year.' },
      { key: 'AUDIT_REPORT', title: 'Audit Report', category: 'AUDIT_REPORT', supportsFy: true, defaultDescription: 'Statutory or tax audit report (Form 3CA/3CB/3CD).' },
    ],
  },
  {
    group: 'Personal',
    templates: [
      { key: 'PAN_CARD', title: 'PAN Card', category: 'OTHER', supportsFy: false, defaultDescription: 'Clear copy of Permanent Account Number (PAN) card.' },
      { key: 'AADHAAR_CARD', title: 'Aadhaar Card', category: 'OTHER', supportsFy: false, defaultDescription: 'Masked or full Aadhaar card copy for KYC/e-filing verification.' },
      { key: 'ADDRESS_PROOF', title: 'Address Proof', category: 'OTHER', supportsFy: false, defaultDescription: 'Recent utility bill, passport, or bank passbook showing current address.' },
    ],
  },
];

export const ALL_DOCUMENT_REQUEST_TEMPLATES = DOCUMENT_REQUEST_TEMPLATE_GROUPS.flatMap((g) =>
  g.templates.map((t) => ({ ...t, group: g.group }))
);

export function findTemplateByKey(key) {
  if (!key) return null;
  return ALL_DOCUMENT_REQUEST_TEMPLATES.find((t) => t.key === key) || null;
}

export const ALLOWED_REQUEST_FILE_TYPES = [
  'pdf',
  'jpg',
  'jpeg',
  'png',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'csv',
];
