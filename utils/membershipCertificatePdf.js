const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;

const COLORS = {
  NAVY: '#081c48',
  GOLD: '#b6862c',
  INK: '#111827',
  SLATE: '#374151',
  MUTED_LINE: '#94a3b8',
  LIGHT_BORDER: '#cbd5e1',
  HEADER_BG: '#f3f4f6',
};

const BENEFIT_TIERS = [
  {
    tier: '1. Bronze Membership',
    range: 'Rs. 1,000 to Rs. 10,000',
    annualProfit: 'Up to 7.75%',
    bonus: '10% bonus',
    desc: 'Membership fee Rs. 1,000 to Rs. 10,000 are eligible up to 7.75% of annual profit, along with a 10% bonus of Annual Dividend.',
  },
  {
    tier: '2. Silver Membership',
    range: 'Rs. 11,000 to Rs. 20,000',
    annualProfit: 'Up to 8.00%',
    bonus: '15% bonus',
    desc: 'Membership fee Rs. 11,000 to Rs. 20,000 are eligible up to 8.00% of annual profit, along with a 15% bonus of Annual Dividend.',
  },
  {
    tier: '3. Gold Membership',
    range: 'Rs. 21,000 to Rs. 30,000',
    annualProfit: 'Up to 8.50%',
    bonus: '20% bonus',
    desc: 'Membership fee Rs. 21,000 to Rs. 30,000 are eligible up to 8.50% of annual profit, along with a 20% bonus of Annual Dividend.',
  },
  {
    tier: '4. Platinum Membership',
    range: 'Rs. 31,000 to Rs. 40,000',
    annualProfit: 'Up to 9.00%',
    bonus: '25% bonus',
    desc: 'Membership fee Rs. 31,000 to Rs. 40,000 are eligible up to 9.00% of annual profit, along with a 25% bonus of Annual Dividend.',
  },
  {
    tier: '5. Diamond Membership',
    range: 'Rs. 41,000 to Rs. 50,000',
    annualProfit: 'Up to 10.00%',
    bonus: '30% bonus',
    desc: 'Membership fee Rs. 41,000 to Rs. 50,000 are eligible up to 10.00% of annual profit, along with a 30% bonus of Annual Dividend.',
  },
];

const TERMS = [
  '1. Statutory Governance: Admission and privileges of membership are governed by Section 406 of the Companies Act, 2013, the Nidhi Rules, 2014, and the Memorandum & Articles of Association of Newutkal Finance Limited.',
  '2. KYC & Account Activation: Operation of Savings Accounts, Fixed Deposits, Recurring Deposits, Loan facilities, and NetBanking access is enabled strictly upon successful branch KYC verification in compliance with regulatory norms.',
  "3. Benefit Tier Applicability: Annual profit eligibility (up to the stated percentage) and annual dividend bonus percentages correspond to the paid membership fee tier recorded in the Company's Register of Members.",
  '4. Non-Transferability: This Membership Certificate is issued exclusively in the name of the Member recorded overleaf and cannot be transferred or pledged except in accordance with the Companies Act, 2013 and applicable nomination rules.',
  '5. Support & Duplicate Issue: For address updates, nominee registration, or duplicate certificate requests, please contact your Home Branch or email info@newutkalfinance.com quoting your Membership / Folio No.',
];

const LOGO_CANDIDATES = [
  path.join(__dirname, '..', 'assets', 'logo.png'),
  path.join(__dirname, '..', '..', 'utkal-frontend', 'public', 'logo.png'),
];

const getLogoPath = () => LOGO_CANDIDATES.find((p) => fs.existsSync(p)) || null;

const DIRECTOR_SIGNATURE_CANDIDATES = [
  path.join(__dirname, '..', 'assets', 'director-signature.png'),
];

const getDirectorSignaturePath = () =>
  DIRECTOR_SIGNATURE_CANDIDATES.find((p) => fs.existsSync(p)) || null;

const SECRETARY_SIGNATURE_CANDIDATES = [
  path.join(__dirname, '..', 'assets', 'secretary-signature.png'),
];

const getSecretarySignaturePath = () =>
  SECRETARY_SIGNATURE_CANDIDATES.find((p) => fs.existsSync(p)) || null;

/**
 * Convert an integer into Indian English words (Crore / Lakh / Thousand / Hundred).
 */
const integerToWords = (num) => {
  const n = Math.floor(Math.abs(Number(num) || 0));
  if (n === 0) return 'Zero';

  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen',
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const twoDigits = (v) => {
    if (v < 20) return ones[v];
    return `${tens[Math.floor(v / 10)]}${v % 10 ? ` ${ones[v % 10]}` : ''}`;
  };

  const threeDigits = (v) => {
    const h = Math.floor(v / 100);
    const rem = v % 100;
    const parts = [];
    if (h) parts.push(`${ones[h]} Hundred`);
    if (rem) parts.push(twoDigits(rem));
    return parts.join(' ');
  };

  const parts = [];
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;

  if (crore) parts.push(`${integerToWords(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (rest) parts.push(threeDigits(rest));

  return parts.join(' ');
};

const amountToWords = (amount) => {
  const numeric = Number(amount);
  const safeAmount = Number.isFinite(numeric) && numeric >= 0 ? numeric : 0;
  const rupees = Math.floor(safeAmount);
  const paise = Math.round((safeAmount - rupees) * 100);

  if (paise > 0) {
    return `Rupees ${integerToWords(rupees)} and ${integerToWords(paise)} Paise Only`;
  }
  return `Rupees ${integerToWords(rupees)} Only`;
};

const formatCurrency = (amount) => {
  const numeric = Number(amount);
  const safeAmount = Number.isFinite(numeric) && numeric >= 0 ? numeric : 0;
  return safeAmount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

const formatDateDDMMYYYY = (dateInput) => {
  const d = dateInput ? new Date(dateInput) : new Date();
  const validDate = Number.isNaN(d.getTime()) ? new Date() : d;
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(validDate);
};

const maskAadhaar = (raw) => {
  const str = String(raw || '').trim();
  const digits = str.replace(/\D/g, '');
  if (digits.length >= 4) {
    return `XXXX-XXXX-${digits.slice(-4)}`;
  }
  return str;
};

const formatIdEntry = (type, number) => {
  const cleanNum = String(number || '').trim();
  if (!cleanNum) return null;

  const cleanType = String(type || 'ID').trim();
  const lowerType = cleanType.toLowerCase();

  if (lowerType.includes('aadhaar') || lowerType.includes('aadhar')) {
    return {
      key: `aadhaar:${cleanNum.replace(/\D/g, '').slice(-4) || cleanNum}`,
      text: `Aadhaar: ${maskAadhaar(cleanNum)}`,
    };
  }

  if (lowerType.includes('pan')) {
    return {
      key: `pan:${cleanNum.toUpperCase()}`,
      text: `PAN: ${cleanNum.toUpperCase()}`,
    };
  }

  const label = cleanType.replace(/\s*card\s*$/i, '').trim() || cleanType;
  return {
    key: `${label.toLowerCase()}:${cleanNum.toUpperCase()}`,
    text: `${label}: ${cleanNum}`,
  };
};

const firstNonEmpty = (...values) => {
  for (const val of values) {
    if (val === null || val === undefined) continue;
    const str = String(val).trim();
    if (str) return str;
  }
  return '';
};

const buildKycRef = (application = {}, member = {}) => {
  const mp = member.personalDetails || {};
  const ap = application.personalDetails || {};
  const md = member.documentDetails || {};
  const ad = application.documentDetails || {};
  const mDocs = member.documents || {};
  const aDocs = application.documents || {};

  const entries = [];
  const seenKeys = new Set();

  const pushUnique = (entry) => {
    if (!entry || seenKeys.has(entry.key)) return;
    seenKeys.add(entry.key);
    entries.push(entry.text);
  };

  const pan = firstNonEmpty(
    ap.pan,
    ap.panNumber,
    ap.panCard,
    application.pan,
    application.panNumber,
    mp.pan,
    mp.panNumber,
    mp.panCard,
    member.pan,
    member.panNumber
  );
  if (pan) {
    pushUnique(formatIdEntry('PAN', pan));
  }

  const idType = firstNonEmpty(
    ad.idProofType,
    aDocs.idProofType,
    application.idProofType,
    md.idProofType,
    mDocs.idProofType,
    member.idProofType
  );
  const idNum = firstNonEmpty(
    ad.idProofNumber,
    aDocs.idProofNumber,
    application.idProofNumber,
    md.idProofNumber,
    mDocs.idProofNumber,
    member.idProofNumber
  );
  if (idNum) {
    pushUnique(formatIdEntry(idType || 'ID Proof', idNum));
  }

  const addrType = firstNonEmpty(
    ad.addressProofType,
    aDocs.addressProofType,
    application.addressProofType,
    md.addressProofType,
    mDocs.addressProofType,
    member.addressProofType
  );
  const addrNum = firstNonEmpty(
    ad.addressProofNumber,
    aDocs.addressProofNumber,
    application.addressProofNumber,
    md.addressProofNumber,
    mDocs.addressProofNumber,
    member.addressProofNumber
  );
  if (addrNum) {
    pushUnique(formatIdEntry(addrType || 'Address Proof', addrNum));
  }

  if (entries.length === 0) {
    const docRefNo = firstNonEmpty(
      ad.docRefNo,
      aDocs.docRefNo,
      application.docRefNo,
      md.docRefNo,
      mDocs.docRefNo,
      member.docRefNo
    );
    if (docRefNo) {
      pushUnique(formatIdEntry('KYC Ref', docRefNo));
    }
  }

  return entries.length > 0 ? entries.join('  |  ') : 'N/A';
};

const buildFullName = (application = {}, member = {}, fallbackName = '') => {
  const mp = member.personalDetails || {};
  const ap = application.personalDetails || {};
  const parts = [
    firstNonEmpty(mp.title, ap.title, member.title, application.title),
    firstNonEmpty(mp.firstName, ap.firstName, member.firstName, application.firstName),
    firstNonEmpty(mp.middleName, ap.middleName, member.middleName, application.middleName),
    firstNonEmpty(mp.lastName, ap.lastName, member.lastName, application.lastName),
  ].filter(Boolean);

  if (parts.length > 0) return parts.join(' ');
  return firstNonEmpty(member.name, application.applicantName, fallbackName, 'Member');
};

const buildFullAddress = (application = {}, member = {}) => {
  const ma = member.addressDetails || {};
  const aa = application.addressDetails || {};
  const parts = [
    firstNonEmpty(ma.address1, aa.address1),
    firstNonEmpty(ma.address2, aa.address2),
    firstNonEmpty(ma.villageTown, aa.villageTown),
    firstNonEmpty(ma.district, aa.district),
    firstNonEmpty(ma.state, aa.state),
    firstNonEmpty(ma.pincode, aa.pincode),
  ].filter(Boolean);

  if (parts.length > 0) return parts.join(', ');

  const commParts = [
    firstNonEmpty(ma.commAddress1, aa.commAddress1),
    firstNonEmpty(ma.commAddress2, aa.commAddress2),
    firstNonEmpty(ma.commVillageTown, aa.commVillageTown),
    firstNonEmpty(ma.commDistrict, aa.commDistrict),
    firstNonEmpty(ma.commState, aa.commState),
    firstNonEmpty(ma.commPincode, aa.commPincode),
  ].filter(Boolean);

  return commParts.length > 0 ? commParts.join(', ') : 'N/A';
};

const resolveAmountPaid = (application = {}, member = {}) => {
  const candidates = [
    application.paymentDetails?.amount,
    member.paymentDetails?.amount,
    application.membershipDetails?.totalContribution,
    member.totalContribution,
    member.membershipDetails?.totalContribution,
    application.totalPaid,
    application.membershipDetails?.membershipAmount,
    member.membershipAmount,
    member.membershipDetails?.membershipAmount,
  ];

  for (const val of candidates) {
    const num = Number(val);
    if (Number.isFinite(num) && num > 0) return num;
  }
  return 200;
};

const drawBorders = (doc) => {
  doc
    .save()
    .rect(24, 24, PAGE_WIDTH - 48, PAGE_HEIGHT - 48)
    .lineWidth(2)
    .stroke(COLORS.NAVY)
    .rect(31, 31, PAGE_WIDTH - 62, PAGE_HEIGHT - 62)
    .lineWidth(0.8)
    .stroke(COLORS.GOLD)
    .restore();
};

const drawFooter = (doc) => {
  doc
    .save()
    .moveTo(48, 768)
    .lineTo(547, 768)
    .lineWidth(0.75)
    .stroke(COLORS.GOLD)
    .restore();

  doc
    .font('Helvetica-Bold')
    .fontSize(8.8)
    .fillColor(COLORS.NAVY)
    .text('NEWUTKAL FINANCE \u2022 TRUST \u2022 GROWTH \u2022 PROSPERITY', 48, 777, {
      width: 499,
      align: 'center',
      characterSpacing: 0.6,
      lineBreak: false,
    });
};

const resolveShareDetails = (application = {}, member = {}) => {
  const numCandidates = [
    application.membershipDetails?.numberOfShares,
    member.numberOfShares,
    member.membershipDetails?.numberOfShares,
    application.numberOfShares,
  ];
  let numberOfShares = 10;
  for (const val of numCandidates) {
    const n = Number(val);
    if (Number.isFinite(n) && n > 0) {
      numberOfShares = n;
      break;
    }
  }

  const valCandidates = [
    application.membershipDetails?.shareValue,
    member.shareValue,
    member.membershipDetails?.shareValue,
    application.shareValue,
  ];
  let shareValue = 10;
  for (const val of valCandidates) {
    const n = Number(val);
    if (Number.isFinite(n) && n > 0) {
      shareValue = n;
      break;
    }
  }

  return { numberOfShares, shareValue };
};

/**
 * Normalize raw MongoDB application/member records into certificate template fields.
 */
const extractCertificateData = ({ application = {}, member = {}, memberId, name, issueDate } = {}) => {
  const resolvedMemberId = firstNonEmpty(memberId, member.memberId, application.memberId);
  const certificateNo = `MC-${resolvedMemberId}`;
  const mp = member.personalDetails || {};
  const ap = application.personalDetails || {};
  const fatherOrSpouse = firstNonEmpty(
    mp.fatherLegalName,
    ap.fatherLegalName,
    member.fatherLegalName,
    application.fatherLegalName,
    'N/A'
  );

  const amountPaid = resolveAmountPaid(application, member);
  const { numberOfShares, shareValue } = resolveShareDetails(application, member);

  return {
    certificateNo,
    memberId: resolvedMemberId,
    issueDate: formatDateDDMMYYYY(issueDate || application.reviewedAt || member.joiningDate || new Date()),
    fullName: buildFullName(application, member, name),
    fatherOrSpouse,
    address: buildFullAddress(application, member),
    kycRef: buildKycRef(application, member),
    numberOfShares,
    shareValue,
    amountPaid,
    amountFormatted: formatCurrency(amountPaid),
    amountInWords: amountToWords(amountPaid),
  };
};

/**
 * Generate the 2-page Membership Certificate PDF matching the approved template.
 * @returns {Promise<{buffer: Buffer, fileName: string, certificateNo: string, data: Object}>}
 */
const generateMembershipCertificatePdf = (input = {}) => {
  const data = extractCertificateData(input);
  const fileName = `Membership_Certificate_${data.certificateNo}.pdf`;

  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margins: { top: 0, bottom: 0, left: 0, right: 0 },
        info: {
          Title: `Membership Certificate - ${data.certificateNo}`,
          Author: 'Newutkal Finance Limited',
          Subject: `Membership Certificate for ${data.fullName} (${data.memberId})`,
        },
      });

      const chunks = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => {
        resolve({
          buffer: Buffer.concat(chunks),
          fileName,
          certificateNo: data.certificateNo,
          data,
        });
      });
      doc.on('error', reject);

      // ============================================================
      // PAGE 1 — MEMBERSHIP CERTIFICATE
      // ============================================================
      drawBorders(doc);

      const logoPath = getLogoPath();
      if (logoPath) {
        doc.image(logoPath, 270.5, 52, { width: 54, height: 54 });
      }

      doc
        .font('Helvetica-Bold')
        .fontSize(26)
        .fillColor(COLORS.NAVY)
        .text('NEWUTKAL', 48, 112, {
          width: PAGE_WIDTH - 96,
          align: 'center',
          characterSpacing: 1.5,
          lineBreak: false,
        });

      doc
        .font('Helvetica-Bold')
        .fontSize(14)
        .fillColor(COLORS.GOLD)
        .text('FINANCE LIMITED', 48, 141, {
          width: PAGE_WIDTH - 96,
          align: 'center',
          characterSpacing: 2.2,
          lineBreak: false,
        });

      doc
        .font('Helvetica-Bold')
        .fontSize(7.8)
        .fillColor(COLORS.INK)
        .text(
          'Reg. No.: U64199OD2026PLC054968,   Plot No\u2014N-5/172, IRC Village, Nayapalli,  Bhubaneswar, Odisha, INDIA, 751015',
          48,
          164,
          { width: PAGE_WIDTH - 96, align: 'center', lineBreak: false }
        );

      doc
        .font('Helvetica-Bold')
        .fontSize(7.8)
        .fillColor(COLORS.SLATE)
        .text(
          'Email: info@newutkalfinance.com   |   Visit us at: https://newutkalfinance.com',
          48,
          176,
          { width: PAGE_WIDTH - 96, align: 'center', lineBreak: false }
        );

      doc
        .save()
        .moveTo(64, 196)
        .lineTo(531, 196)
        .lineWidth(0.75)
        .stroke(COLORS.GOLD)
        .restore();

      const certTitle = 'MEMBERSHIP & SHARE CERTIFICATE';
      doc.font('Helvetica-Bold').fontSize(18.5);
      const titleWidth = doc.widthOfString(certTitle, { characterSpacing: 0.7 });
      const titleUnderlineStart = (PAGE_WIDTH - titleWidth) / 2;

      doc
        .fillColor(COLORS.NAVY)
        .text(certTitle, 48, 216, {
          width: PAGE_WIDTH - 96,
          align: 'center',
          characterSpacing: 0.7,
          lineBreak: false,
        });

      doc
        .save()
        .moveTo(titleUnderlineStart, 239)
        .lineTo(titleUnderlineStart + titleWidth, 239)
        .lineWidth(1.2)
        .stroke(COLORS.NAVY)
        .restore();

      doc
        .font('Helvetica-Oblique')
        .fontSize(9.5)
        .fillColor(COLORS.SLATE)
        .text(
          'Incorporated Under The Companies Act 2013.',
          48,
          248,
          { width: PAGE_WIDTH - 96, align: 'center', lineBreak: false }
        );

      // Metadata grid
      const leftColX = 68;
      const rightColX = 332;
      const metaY1 = 278;
      const metaY2 = 296;

      doc.font('Helvetica').fontSize(9.8).fillColor(COLORS.INK);
      const certLabel = 'Certificate No.:  ';
      doc.text(certLabel, leftColX, metaY1, { lineBreak: false });
      doc
        .font('Helvetica-Bold')
        .fontSize(9.8)
        .text(data.certificateNo, leftColX + doc.widthOfString(certLabel), metaY1, { lineBreak: false });

      doc.font('Helvetica').fontSize(9.8).fillColor(COLORS.INK);
      const dateLabel = 'Date of Issue:  ';
      doc.text(dateLabel, rightColX, metaY1, { lineBreak: false });
      doc
        .font('Helvetica-Bold')
        .fontSize(9.8)
        .text(data.issueDate, rightColX + doc.widthOfString(dateLabel), metaY1, { lineBreak: false });

      doc.font('Helvetica').fontSize(9.8).fillColor(COLORS.INK);
      const folioLabel = 'Membership / Folio No.:  ';
      doc.text(folioLabel, leftColX, metaY2, { lineBreak: false });
      doc
        .font('Helvetica-Bold')
        .fontSize(9.8)
        .text(data.memberId, leftColX + doc.widthOfString(folioLabel), metaY2, { lineBreak: false });

      doc
        .font('Helvetica')
        .fontSize(9.8)
        .fillColor(COLORS.INK)
        .text('Distinctive Nos.:  _________  to  _________', rightColX, metaY2, { lineBreak: false });

      // Member details
      const contentWidth = 524 - leftColX;
      let cursorY = 330;

      // Full Name
      doc.font('Helvetica').fontSize(10.2).fillColor(COLORS.INK);
      const certifyLabel = 'This is to certify that   ';
      const certifyLabelW = doc.widthOfString(certifyLabel);
      doc.text('This is to certify that', leftColX, cursorY, { lineBreak: false });
      doc
        .font('Helvetica-Bold')
        .fontSize(10.2)
        .fillColor(COLORS.NAVY)
        .text(data.fullName, leftColX + certifyLabelW, cursorY, {
          width: 524 - (leftColX + certifyLabelW),
          lineBreak: false,
        });
      doc
        .save()
        .moveTo(leftColX + certifyLabelW, cursorY + 15)
        .lineTo(524, cursorY + 15)
        .lineWidth(0.6)
        .stroke(COLORS.MUTED_LINE)
        .restore();

      cursorY += 20;

      // Father / Spouse
      doc.font('Helvetica').fontSize(10.2).fillColor(COLORS.INK);
      const fatherLabel = 'Father / Spouse:  ';
      const fatherLabelW = doc.widthOfString(fatherLabel);
      doc.text('Father / Spouse:', leftColX, cursorY, { lineBreak: false });
      doc
        .font('Helvetica-Bold')
        .fontSize(10.2)
        .fillColor(COLORS.NAVY)
        .text(data.fatherOrSpouse, leftColX + fatherLabelW, cursorY, {
          width: 524 - (leftColX + fatherLabelW),
          lineBreak: false,
        });
      doc
        .save()
        .moveTo(leftColX + fatherLabelW, cursorY + 15)
        .lineTo(524, cursorY + 15)
        .lineWidth(0.6)
        .stroke(COLORS.MUTED_LINE)
        .restore();

      cursorY += 20;

      // Address (supports wrapping for long addresses)
      doc.font('Helvetica').fontSize(10.2).fillColor(COLORS.INK);
      const addrLabel = 'Address: ';
      const addrLabelW = doc.widthOfString(addrLabel);
      doc.text(addrLabel, leftColX, cursorY, { lineBreak: false });
      doc.font('Helvetica-Bold').fontSize(10.2).fillColor(COLORS.INK);
      const addrTextOptions = { width: 524 - (leftColX + addrLabelW), lineGap: 2 };
      const addrHeight = doc.heightOfString(data.address, addrTextOptions);
      doc.text(data.address, leftColX + addrLabelW, cursorY, addrTextOptions);

      cursorY += Math.max(20, addrHeight + 8);

      // PAN / KYC Ref
      doc.font('Helvetica').fontSize(10.2).fillColor(COLORS.INK);
      const kycLabel = 'PAN / KYC Ref : ';
      const kycLabelW = doc.widthOfString(kycLabel);
      doc.text(kycLabel, leftColX, cursorY, { lineBreak: false });
      doc.font('Helvetica-Bold').fontSize(10.2).fillColor(COLORS.INK);
      const kycTextOptions = { width: 524 - (leftColX + kycLabelW), lineGap: 2 };
      const kycHeight = doc.heightOfString(data.kycRef, kycTextOptions);
      doc.text(data.kycRef, leftColX + kycLabelW, cursorY, kycTextOptions);

      cursorY += Math.max(24, kycHeight + 12);

      // Helper to render mixed-style centered inline text without PDFKit continued+align overlap
      const drawCenteredRuns = (runs, y, fontSize) => {
        const measured = runs.map((r) => {
          doc.font(r.font || 'Helvetica').fontSize(fontSize);
          return { ...r, width: doc.widthOfString(r.text) };
        });
        const totalWidth = measured.reduce((sum, r) => sum + r.width, 0);
        let x = (PAGE_WIDTH - totalWidth) / 2;
        measured.forEach((r) => {
          doc
            .font(r.font || 'Helvetica')
            .fontSize(fontSize)
            .fillColor(r.color || COLORS.INK)
            .text(r.text, x, y, { lineBreak: false });
          x += r.width;
        });
      };

      // Admission & Equity Shares statement (clean bold values, zero square brackets)
      drawCenteredRuns(
        [
          { text: 'is the registered holder of ' },
          { text: `${data.numberOfShares}`, font: 'Helvetica-Bold', color: COLORS.NAVY },
          { text: ' Equity Shares of ' },
          { text: `Rs. ${data.shareValue}`, font: 'Helvetica-Bold', color: COLORS.NAVY },
          { text: ' each, fully paid up, and is admitted as a' },
        ],
        cursorY,
        10.2
      );
      drawCenteredRuns(
        [
          { text: 'Member of ' },
          { text: 'NEWUTKAL FINANCE LIMITED', font: 'Helvetica-Bold', color: COLORS.NAVY },
          { text: ' under the Companies Act, 2013.' },
        ],
        cursorY + 15.5,
        10.2
      );

      // Total Amount Paid block
      const feesTopY = Math.max(460, cursorY + 50);
      doc
        .save()
        .moveTo(88, feesTopY)
        .lineTo(507, feesTopY)
        .lineWidth(0.5)
        .stroke(COLORS.LIGHT_BORDER)
        .restore();

      const amountRuns = [
        { text: 'Total Amount Paid: ' },
        { text: `Rs. ${data.amountFormatted}`, font: 'Helvetica-Bold', color: COLORS.NAVY },
        { text: '  (in words: ' },
        { text: data.amountInWords, font: 'Helvetica-Bold', color: COLORS.INK },
        { text: ')' },
      ];
      // Shrink slightly only if amountInWords is unusually long so it always fits inside borders
      let amountFontSize = 10.2;
      const measureTotal = (fsz) =>
        amountRuns.reduce((sum, r) => {
          doc.font(r.font || 'Helvetica').fontSize(fsz);
          return sum + doc.widthOfString(r.text);
        }, 0);
      while (amountFontSize > 7.8 && measureTotal(amountFontSize) > 460) {
        amountFontSize -= 0.4;
      }
      drawCenteredRuns(amountRuns, feesTopY + 14.5, amountFontSize);

      const feesBottomY = feesTopY + 42;
      doc
        .save()
        .moveTo(88, feesBottomY)
        .lineTo(507, feesBottomY)
        .lineWidth(0.5)
        .stroke(COLORS.LIGHT_BORDER)
        .restore();

      // Authority & Signature lines (with Director signature image)
      doc
        .font('Helvetica-Oblique')
        .fontSize(10)
        .fillColor(COLORS.INK)
        .text('Given under the authority of the Company', 48, 590, {
          width: PAGE_WIDTH - 96,
          align: 'center',
          lineBreak: false,
        });

      // Swapped per user confirmation: secretary-signature.png on left (Director), director-signature.png on right (Director / Company Secretary)
      const directorSigPath = getDirectorSignaturePath();
      const secretarySigPath = getSecretarySignaturePath();
      if (secretarySigPath) {
        doc.image(secretarySigPath, 96, 608, { fit: [120, 48], align: 'center', valign: 'bottom' });
      }
      if (directorSigPath) {
        doc.image(directorSigPath, 378, 608, { fit: [120, 48], align: 'center', valign: 'bottom' });
      }

      doc
        .save()
        .moveTo(74, 658)
        .lineTo(238, 658)
        .moveTo(350, 658)
        .lineTo(526, 658)
        .lineWidth(0.75)
        .stroke(COLORS.INK)
        .restore();

      doc
        .font('Helvetica-Bold')
        .fontSize(9.4)
        .fillColor(COLORS.NAVY)
        .text('Director (DIN: ___________)', 74, 663, { width: 164, align: 'center', lineBreak: false })
        .text('Director / Company Secretary', 350, 663, { width: 176, align: 'center', lineBreak: false });

      doc
        .font('Helvetica')
        .fontSize(9.2)
        .fillColor(COLORS.INK)
        .text('Name: _________________', 74, 681, { width: 164, align: 'center', lineBreak: false })
        .text('Name: _________________', 350, 681, { width: 176, align: 'center', lineBreak: false });

      drawFooter(doc);

      // ============================================================
      // PAGE 2 — MEMBERSHIP BENEFIT DESCRIPTIONS
      // ============================================================
      doc.addPage({ size: 'A4', margins: { top: 0, bottom: 0, left: 0, right: 0 } });
      drawBorders(doc);

      // Header left
      doc
        .font('Helvetica-Bold')
        .fontSize(14)
        .fillColor(COLORS.NAVY)
        .text('NEWUTKAL', 48, 48, { characterSpacing: 1.2, lineBreak: false });
      doc
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .fillColor(COLORS.GOLD)
        .text('FINANCE LIMITED', 48, 64, { characterSpacing: 1.4, lineBreak: false });

      // Header right
      doc
        .font('Helvetica-Bold')
        .fontSize(11)
        .fillColor(COLORS.INK)
        .text('MEMBERSHIP BENEFIT DESCRIPTIONS', 280, 49, {
          width: 267,
          align: 'right',
          characterSpacing: 0.4,
          lineBreak: false,
        });
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor(COLORS.SLATE)
        .text(`Certificate No.: ${data.certificateNo}   |   Folio No.: ${data.memberId}`, 250, 64, {
          width: 297,
          align: 'right',
          lineBreak: false,
        });

      doc
        .save()
        .moveTo(48, 84)
        .lineTo(547, 84)
        .lineWidth(1)
        .stroke(COLORS.INK)
        .restore();

      // Paid Fee summary box
      doc
        .save()
        .rect(48, 102, 499, 36)
        .lineWidth(0.6)
        .stroke(COLORS.LIGHT_BORDER)
        .restore();

      doc
        .font('Helvetica-Bold')
        .fontSize(8.8)
        .fillColor(COLORS.INK)
        .text(`Paid Membership Fee Recorded: Rs. ${data.amountFormatted} (${data.memberId})`, 60, 109, {
          width: 475,
          lineBreak: false,
        });

      doc
        .font('Helvetica')
        .fontSize(8.2)
        .fillColor(COLORS.SLATE)
        .text(
          'Below are the official Membership Benefit Descriptions applicable to membership fee tiers from Rs. 1,000 to Rs. 50,000.',
          60,
          122,
          { width: 475, lineBreak: false }
        );

      // Membership Criteria, Fees and Benefits
      doc
        .font('Helvetica-Bold')
        .fontSize(11)
        .fillColor(COLORS.INK)
        .text('Membership Criteria, Fees and Benefits', 48, 154, { lineBreak: false });

      // Table header
      doc
        .save()
        .rect(48, 172, 499, 24)
        .fillAndStroke(COLORS.HEADER_BG, COLORS.INK)
        .restore();

      doc.font('Helvetica-Bold').fontSize(7.8).fillColor(COLORS.INK);
      doc.text('Tier', 52, 180, { width: 90, lineBreak: false });
      doc.text('Fee Range', 146, 180, { width: 90, lineBreak: false });
      doc.text('Annual Profit', 238, 180, { width: 60, lineBreak: false });
      doc.text('Dividend Bonus', 300, 180, { width: 62, lineBreak: false });
      doc.text('Membership Benefit Description', 364, 180, { width: 179, lineBreak: false });

      // Table rows
      let rowY = 196;
      const rowHeight = 54;
      BENEFIT_TIERS.forEach((row) => {
        doc
          .save()
          .rect(48, rowY, 499, rowHeight)
          .lineWidth(0.5)
          .stroke(COLORS.LIGHT_BORDER)
          .restore();

        doc
          .font('Helvetica-Bold')
          .fontSize(8.2)
          .fillColor(COLORS.NAVY)
          .text(row.tier, 52, rowY + 10, { width: 90, lineGap: 1.5 });

        doc
          .font('Helvetica')
          .fontSize(7.8)
          .fillColor(COLORS.INK)
          .text(row.range, 146, rowY + 14, { width: 90, lineBreak: false });

        doc
          .font('Helvetica-Bold')
          .fontSize(8.0)
          .fillColor(COLORS.INK)
          .text(row.annualProfit, 238, rowY + 14, { width: 60, lineBreak: false })
          .text(row.bonus, 300, rowY + 14, { width: 60, lineBreak: false });

        doc
          .font('Helvetica')
          .fontSize(7.6)
          .fillColor(COLORS.INK)
          .text(row.desc, 364, rowY + 10, { width: 178, lineGap: 1.5 });

        rowY += rowHeight;
      });

      // Terms, Conditions & Member Guidelines
      doc
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .fillColor(COLORS.INK)
        .text('Terms, Conditions & Member Guidelines', 48, 490, { lineBreak: false });

      doc
        .save()
        .moveTo(48, 504)
        .lineTo(547, 504)
        .lineWidth(0.5)
        .stroke(COLORS.LIGHT_BORDER)
        .restore();

      let termY = 516;
      doc.font('Helvetica').fontSize(8.8).fillColor(COLORS.INK);
      TERMS.forEach((term) => {
        doc.text(term, 48, termY, { width: 499, lineGap: 2 });
        termY += 32.3;
      });

      drawFooter(doc);

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
};

module.exports = {
  generateMembershipCertificatePdf,
  extractCertificateData,
  amountToWords,
  formatDateDDMMYYYY,
  buildKycRef,
  buildFullAddress,
};
