const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');
const Application = require('../models/Application');
const User = require('../models/User');
const Member = require('../models/Member');
const Payment = require('../models/Payment');
const Referral = require('../models/Referral');
const { generateTempPassword } = require('../utils/generatePassword');
const { generateMembershipCertificatePdf } = require('../utils/membershipCertificatePdf');
const { sendCredentialsEmail, sendMembershipCertificateEmail } = require('../utils/sendEmail');
const { generateMemberId } = require('../utils/memberIdGenerator');
const { generatePaymentId } = require('../utils/paymentIdGenerator');

/**
 * @desc    Create a new membership application
 * @route   POST /api/applications
 * @access  Public
 */
const createApplication = async (req, res) => {
  console.log("POST /api/applications received");
  try {
    const formData = req.body || {};

    const parseIfJson = (val) => {
      if (typeof val === 'string') {
        try {
          return JSON.parse(val);
        } catch (e) {
          return val;
        }
      }
      return val || {};
    };

    const personal = parseIfJson(formData.personal || formData.personalDetails);
    const address = parseIfJson(formData.address || formData.addressDetails);
    const account = parseIfJson(formData.account);
    const nominee = parseIfJson(formData.nominee || formData.nomineeDetails);
    const shares = parseIfJson(formData.shares || formData.membershipDetails);
    const documents = parseIfJson(formData.documents || formData.documentDetails);
    const witness = parseIfJson(formData.witness || formData.witnessDetails);
    const declaration = parseIfJson(formData.declaration || formData.declarationDetails);

    // Basic Validation / Fallbacks for empty submission
    const email = address.email || account.email || formData.email || `applicant_${Date.now()}@utkalfinance.com`;
    const mobile = address.mobile || account.mobile || formData.mobile || '9861000000';
    const firstName = personal.firstName || 'Applicant';
    const lastName = personal.lastName || 'Member';

    // Generate safe unique Application ID: NUF-1001, NUF-1002, etc.
    let generatedAppId = '';
    let isUnique = false;
    let attempts = 0;

    const lastApplication = await Application.findOne({ applicationId: /^NUF-\d+$/ })
      .sort({ createdAt: -1 })
      .exec();

    let nextNumber = 1001;
    if (lastApplication && lastApplication.applicationId) {
      const match = lastApplication.applicationId.match(/NUF-(\d+)/);
      if (match) {
        nextNumber = Math.max(1001, parseInt(match[1], 10) + 1);
      }
    }

    while (!isUnique && attempts < 20) {
      generatedAppId = `NUF-${nextNumber}`;
      const existing = await Application.findOne({ applicationId: generatedAppId });
      if (!existing) {
        isUnique = true;
      } else {
        nextNumber++;
        attempts++;
      }
    }

    // Extract uploaded files from req.files or pre-uploaded file URLs in req.body
    const reqFiles = req.files || [];
    const payment = parseIfJson(formData.payment || formData.paymentDetails);

    const getFileUrl = (fieldNames = []) => {
      const names = Array.isArray(fieldNames) ? fieldNames : [fieldNames];
      if (Array.isArray(reqFiles)) {
        const found = reqFiles.find((f) => f && names.includes(f.fieldname));
        if (found && found.filename) return `/uploads/documents/${found.filename}`;
      } else if (reqFiles && typeof reqFiles === 'object') {
        for (const name of names) {
          if (Array.isArray(reqFiles[name]) && reqFiles[name][0]?.filename) {
            return `/uploads/documents/${reqFiles[name][0].filename}`;
          }
          if (reqFiles[name]?.filename) {
            return `/uploads/documents/${reqFiles[name].filename}`;
          }
        }
      }
      return null;
    };

    const idProofUrl =
      getFileUrl(['idProof', 'doc2_govId', 'idProofFile']) ||
      (typeof documents.idProofUrl === 'string' && documents.idProofUrl) ||
      (typeof documents.idProofFile === 'string' && documents.idProofFile) ||
      (typeof documents.idProof === 'string' && documents.idProof) ||
      (typeof documents.doc2_govId === 'string' && documents.doc2_govId) ||
      (typeof formData.idProofUrl === 'string' && formData.idProofUrl) ||
      (typeof formData.idProofFile === 'string' && formData.idProofFile) ||
      (typeof formData.idProof === 'string' && formData.idProof) ||
      (typeof formData.doc2_govId === 'string' && formData.doc2_govId) ||
      '';

    const addressProofUrl =
      getFileUrl(['addressProof', 'addressProofFile']) ||
      (typeof documents.addressProofUrl === 'string' && documents.addressProofUrl) ||
      (typeof documents.addressProofFile === 'string' && documents.addressProofFile) ||
      (typeof documents.addressProof === 'string' && documents.addressProof) ||
      (typeof formData.addressProofUrl === 'string' && formData.addressProofUrl) ||
      (typeof formData.addressProofFile === 'string' && formData.addressProofFile) ||
      '';

    const photoUrl =
      getFileUrl(['photo', 'doc1_photo', 'photoFile']) ||
      (typeof documents.photoUrl === 'string' && documents.photoUrl) ||
      (typeof documents.photoFile === 'string' && documents.photoFile) ||
      (typeof documents.photo === 'string' && documents.photo) ||
      (typeof formData.photoUrl === 'string' && formData.photoUrl) ||
      (typeof formData.photoFile === 'string' && formData.photoFile) ||
      '';

    const signatureUrl =
      getFileUrl(['signature', 'signatureFile']) ||
      (typeof documents.signatureUrl === 'string' && documents.signatureUrl) ||
      (typeof documents.signatureFile === 'string' && documents.signatureFile) ||
      (typeof documents.signature === 'string' && documents.signature) ||
      (typeof formData.signatureUrl === 'string' && formData.signatureUrl) ||
      (typeof formData.signatureFile === 'string' && formData.signatureFile) ||
      '';

    const paymentReceiptUrl =
      getFileUrl(['paymentReceipt', 'receiptFile']) ||
      (typeof payment.receiptUrl === 'string' && payment.receiptUrl) ||
      (typeof payment.receiptFile === 'string' && payment.receiptFile) ||
      (typeof payment.receiptFile?.previewUrl === 'string' && payment.receiptFile.previewUrl) ||
      documents.paymentReceiptUrl ||
      '';

    const doc3Url =
      getFileUrl(['doc3_eduCert', 'doc3_eduCertFile']) ||
      (typeof documents.doc3_eduCert === 'string' && documents.doc3_eduCert) ||
      (typeof formData.doc3_eduCert === 'string' && formData.doc3_eduCert) ||
      '';

    const doc4Url =
      getFileUrl(['doc4_birthCert', 'doc4_birthCertFile']) ||
      (typeof documents.doc4_birthCert === 'string' && documents.doc4_birthCert) ||
      (typeof formData.doc4_birthCert === 'string' && formData.doc4_birthCert) ||
      '';

    const doc5Url =
      getFileUrl(['doc5_utility', 'doc5_utilityFile']) ||
      (typeof documents.doc5_utility === 'string' && documents.doc5_utility) ||
      (typeof formData.doc5_utility === 'string' && formData.doc5_utility) ||
      '';

    // Process additional documents array (filter out any duplicates of named slots)
    let additionalDocs = (Array.isArray(documents.additionalDocuments)
      ? documents.additionalDocuments
      : []
    ).filter(
      (d) =>
        d &&
        d.documentType !== 'Educational Certificate' &&
        d.documentType !== 'Birth / PAN Certificate' &&
        d.documentType !== 'Financial / Utility Document' &&
        d.documentType !== 'Payment Receipt' &&
        d.documentUrl !== doc3Url &&
        d.documentUrl !== doc4Url &&
        d.documentUrl !== doc5Url &&
        d.documentUrl !== paymentReceiptUrl
    );

    const extraFieldMappings = [
      { field: 'panCard', type: 'PAN Card', name: 'PAN Card' },
      { field: 'incomeCert', type: 'Income Certificate', name: 'Income Certificate' },
    ];

    extraFieldMappings.forEach((mapping) => {
      if (reqFiles[mapping.field]?.[0]) {
        const fileUrl = `/uploads/documents/${reqFiles[mapping.field][0].filename}`;
        if (!additionalDocs.some(d => d.documentUrl === fileUrl)) {
          additionalDocs.push({
            documentType: mapping.type,
            documentName: mapping.name,
            documentUrl: fileUrl,
            uploadedAt: new Date(),
          });
        }
      }
    });

    if (paymentReceiptUrl && !additionalDocs.some(d => d.documentType === 'Payment Receipt' || d.documentUrl === paymentReceiptUrl)) {
      additionalDocs.push({
        documentType: 'Payment Receipt',
        documentName: '₹200 Statutory Membership Payment Screenshot',
        documentUrl: paymentReceiptUrl,
        uploadedAt: new Date(),
      });
    }

    const sanitizedDocuments = {
      idProofType: documents.idProofType || 'Aadhaar Card',
      idProofNumber: (documents.idProofNumber || formData.idProofNumber || '').trim(),
      idProofUrl: idProofUrl,
      idProofFile: idProofUrl,
      idProof: idProofUrl,
      doc2_govId: idProofUrl,
      addressProofType: documents.addressProofType || 'Aadhaar Card',
      addressProofNumber: (documents.addressProofNumber || formData.addressProofNumber || '').trim(),
      addressProofUrl: addressProofUrl,
      addressProofFile: addressProofUrl,
      addressProof: addressProofUrl,
      photoUrl: photoUrl,
      photoFile: photoUrl,
      photo: photoUrl,
      doc1_photo: photoUrl,
      signatureUrl: signatureUrl,
      signatureFile: signatureUrl,
      signature: signatureUrl,
      doc3_eduCert: doc3Url,
      doc4_birthCert: doc4Url,
      doc5_utility: doc5Url,
      paymentReceiptUrl: paymentReceiptUrl,
      additionalDocuments: additionalDocs,
    };

    const applicationData = {
      applicationId: generatedAppId,
      status: 'pending',
      submittedAt: new Date(),
      personalDetails: {
        title: personal.title || '',
        firstName: personal.firstName || '',
        middleName: personal.middleName || '',
        lastName: personal.lastName || '',
        relationshipPrefix: personal.relationshipPrefix || '',
        fatherLegalName: personal.fatherLegalName || '',
        dob: personal.dob || '',
        age: personal.age ? String(personal.age) : '',
        gender: personal.gender || '',
        maritalStatus: personal.maritalStatus || '',
        education: personal.education || '',
        religion: personal.religion || '',
        category: personal.category || '',
        occupation: personal.occupation || '',
        pan: (personal.pan || personal.panNumber || formData.pan || formData.panNumber || '').trim().toUpperCase(),
      },
      contactDetails: {
        mobile: mobile,
        email: email,
      },
      addressDetails: {
        address1: address.address1 || '',
        address2: address.address2 || '',
        villageTown: address.villageTown || '',
        district: address.district || '',
        state: address.state || 'Odisha',
        pincode: address.pincode || '',
        country: address.country || 'India',
        sameAsResidential: address.sameAsResidential !== false,
        commAddress1: address.commAddress1 || '',
        commAddress2: address.commAddress2 || '',
        commVillageTown: address.commVillageTown || '',
        commDistrict: address.commDistrict || '',
        commState: address.commState || 'Odisha',
        commPincode: address.commPincode || '',
        commCountry: address.commCountry || 'India',
      },
      nomineeDetails: {
        fullName: nominee.fullName || (nominee.firstName ? `${nominee.firstName} ${nominee.lastName || ''}`.trim() : ''),
        relationship: nominee.relationship || '',
        dob: nominee.dob || '',
        mobile: nominee.mobile || '',
        address: nominee.address || '',
        sameAsApplicant: nominee.sameAsApplicant !== false,
        isMinor: nominee.isMinor === true,
        guardianName: nominee.guardianName || '',
        guardianRelationship: nominee.guardianRelationship || '',
      },
      membershipDetails: {
        membershipType: account.membershipType || 'Associate Member',
        membershipAmount: account.membershipAmount || '200',
        preferredCommunication: account.preferredCommunication || 'Both',
        branch: account.assignedBranch || account.branch || '',
        numberOfShares: Number(shares.numberOfShares) || 10,
        shareValue: Number(shares.shareValue) || 10,
        processingFee: Number(shares.processingFee) || 100,
        totalContribution: Number(shares.totalContribution) || 200,
      },
      paymentDetails: {
        method: payment.method || payment.paymentMethod || 'UPI (IndusInd Bank QR)',
        amount: Number(payment.amount) || Number(shares.totalContribution) || 200,
        utrNumber: payment.utrNumber || payment.utr || 'UPI_ATTACHED',
        receiptUrl: paymentReceiptUrl,
        receiptFileName: payment.receiptFileName || payment.receiptFile?.name || 'UPI_Payment_Receipt.png',
        paymentStatus: 'pending',
        paidAt: new Date(),
      },
      documentDetails: sanitizedDocuments,
      witnessDetails: {
        witness1Name: witness.witness1Name || '',
        witness1Mobile: witness.witness1Mobile || '',
        witness1Address: witness.witness1Address || '',
        witness1Occupation: witness.witness1Occupation || '',
        witness1Relationship: witness.witness1Relationship || '',
        witness2Name: witness.witness2Name || '',
        witness2Mobile: witness.witness2Mobile || '',
        witness2Address: witness.witness2Address || '',
        witness2Occupation: witness.witness2Occupation || '',
        witness2Relationship: witness.witness2Relationship || '',
      },
      declarationDetails: {
        confirmInfoTrue: declaration.confirmInfoTrue === true,
        agreeTerms: declaration.agreeTerms === true,
        consentProcessing: declaration.consentProcessing === true,
        signatureName: declaration.signatureName || '',
        declarationDate: declaration.declarationDate || new Date().toISOString().split('T')[0],
      },
    };

    // 8. Capture Referral Attribution & Auto-record into Referral collection
    const referralCode = (
      formData.referralCode ||
      formData.ref ||
      account.referralCode ||
      account.agentCode ||
      formData.membershipDetails?.introducer ||
      formData.introducer ||
      ''
    ).trim();

    if (referralCode) {
      try {
        let referrerMember = await Member.findOne({
          $or: [
            { memberId: new RegExp(`^${referralCode}$`, 'i') },
            ...(mongoose.Types.ObjectId.isValid(referralCode) ? [{ _id: referralCode }] : []),
          ],
        }).lean();

        let referrerUser = null;
        if (!referrerMember) {
          referrerUser = await User.findOne({
            $or: [
              { memberId: new RegExp(`^${referralCode}$`, 'i') },
              { username: new RegExp(`^${referralCode}$`, 'i') },
              ...(mongoose.Types.ObjectId.isValid(referralCode) ? [{ _id: referralCode }] : []),
            ],
          }).lean();
        }

        const distName =
          referrerMember?.addressDetails?.district ||
          referrerMember?.district ||
          referrerUser?.assignedDistrict ||
          address.district ||
          'Khurda';

        const count = await Referral.countDocuments();
        const cleanDist = distName.replace(/\s*circle/i, '').trim();
        const prefix = cleanDist ? cleanDist.slice(0, 3).toUpperCase() : 'REF';
        const referralId = `REF-${prefix}-${String(count + 1).padStart(4, '0')}`;

        const associateName =
          referrerMember?.name ||
          referrerUser?.name ||
          `Associate (${referralCode})`;

        const associateMemberId =
          referrerMember?.memberId ||
          referrerUser?.memberId ||
          referralCode;

        const applicantFullName = [
          personal.title,
          personal.firstName,
          personal.middleName,
          personal.lastName,
        ]
          .filter(Boolean)
          .join(' ')
          .trim() || 'New Applicant';

        const newReferral = await Referral.create({
          referralId,
          district: distName,
          districtPartnerId: referrerUser?.role === 'district_admin' ? referrerUser._id : null,
          associateId: referrerMember?._id || null,
          associateMemberId: associateMemberId,
          associateName: associateName,
          customerName: applicantFullName,
          mobile: mobile,
          email: email,
          address: [address.villageTown, address.district, address.state].filter(Boolean).join(', '),
          referralType: 'Member Registration',
          investmentAmount: 0,
          tenureMonths: 12,
          status: 'New',
          referralCode: referralCode,
          notes: `Registered online via referral link of ${associateName}`,
          createdBy: associateName,
        });

        applicationData.referralId = newReferral.referralId;
        if (!applicationData.membershipDetails) applicationData.membershipDetails = {};
        applicationData.membershipDetails.introducer = associateMemberId;
      } catch (refErr) {
        console.error('Notice: Could not auto-record referral record:', refErr.message);
      }
    }

    // Set initial application role and approvalStatus
    const initialRole = (account.membershipType || formData.role || account.role || '').toLowerCase().includes('associate') ? 'associate' : 'member';
    applicationData.role = initialRole;
    applicationData.approvalStatus = 'pending';

    const newApplication = await Application.create(applicationData);
    console.log(`Application saved successfully: ${newApplication.applicationId} with initial role: ${initialRole}`);

    // Create or link User account with pending approvalStatus (No access until admin approval)
    try {
      const userEmail = email.toLowerCase().trim();
      const rawPassword = account.password || generateTempPassword(10);
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(rawPassword, salt);

      const applicantFullName = [
        personal.title,
        personal.firstName,
        personal.middleName,
        personal.lastName,
      ]
        .filter(Boolean)
        .join(' ')
        .trim() || 'New Applicant';

      await User.findOneAndUpdate(
        {
          $or: [
            { applicationId: newApplication._id },
            { email: userEmail },
          ],
        },
        {
          $set: {
            name: applicantFullName,
            email: userEmail,
            mobile: mobile,
            password: hashedPassword,
            role: initialRole,
            status: 'pending',
            approvalStatus: 'pending',
            applicationId: newApplication._id,
            mustChangePassword: true,
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
    } catch (userCreateErr) {
      console.warn('Notice on initial user creation for application:', userCreateErr.message);
    }

    return res.status(201).json({
      success: true,
      message: 'Application submitted successfully',
      application: newApplication,
    });
  } catch (error) {
    console.error('Error creating application:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to submit application',
    });
  }
};

/**
 * @desc    Get all membership applications
 * @route   GET /api/applications
 * @access  Public / Admin
 */
const getApplications = async (req, res) => {
  try {
    const applications = await Application.find().sort({ createdAt: -1 }).lean();
    return res.status(200).json({
      success: true,
      count: applications.length,
      applications,
    });
  } catch (error) {
    console.error('Error fetching applications:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to fetch applications',
    });
  }
};

/**
 * @desc    Update application status (Admin approval API)
 * @route   PATCH /api/applications/:id/status
 * @access  Public / Admin
 */
const updateApplicationStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, role } = req.body;

    const allowedStatuses = ['pending', 'approved', 'rejected'];

    if (!status || !allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid status. Allowed statuses are: pending, approved, rejected',
      });
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({
        success: false,
        message: 'Application not found',
      });
    }

    const application = await Application.findById(id);

    if (!application) {
      return res.status(404).json({
        success: false,
        message: 'Application not found',
      });
    }

    // Normalize requested role safely (case-insensitive, variant-tolerant)
    const rawRole = (role || req.body?.accountType || req.body?.roleType || '').toString().toLowerCase().trim();
    let targetRole;
    if (rawRole === 'associate' || rawRole.includes('associate')) {
      targetRole = 'associate';
    } else if (rawRole === 'member' || rawRole.includes('member')) {
      targetRole = 'member';
    } else {
      const appMembership = (application.membershipDetails?.membershipType || application.role || '').toLowerCase();
      targetRole = appMembership.includes('associate') ? 'associate' : 'member';
    }
    const targetMembershipType = targetRole === 'associate' ? 'Associate Member' : 'Member';

    // APPROVAL FLOW
    if (status === 'approved') {
      const email = (application.contactDetails?.email || application.email || '').toLowerCase().trim();
      const mobile = application.contactDetails?.mobile || application.mobile || '';

      if (!email) {
        return res.status(400).json({
          success: false,
          message: 'Application contact email is missing. Cannot create member login account.',
        });
      }

      const p = application.personalDetails || {};
      const nameParts = [p.title, p.firstName, p.middleName, p.lastName].filter(Boolean);
      const name = nameParts.length > 0 ? nameParts.join(' ') : 'Applicant';

      // 1. If application is already approved, update role & synchronization if requested
      if (application.status === 'approved') {
        const updatedUser = await User.findOneAndUpdate(
          {
            $or: [
              { applicationId: application._id },
              ...(application.memberId ? [{ memberId: application.memberId }] : []),
            ],
          },
          {
            $set: {
              role: targetRole,
              approvalStatus: 'approved',
              status: 'active',
              name,
              email,
              ...(mobile ? { mobile } : {}),
              ...(application.memberId ? { memberId: application.memberId } : {}),
              applicationId: application._id,
            },
          },
          { new: true, runValidators: true }
        );

        if (!application.membershipDetails) application.membershipDetails = {};
        application.membershipDetails.membershipType = targetMembershipType;
        application.role = targetRole;
        application.approvalStatus = 'approved';
        await application.save();

        const updatedMember = await Member.findOneAndUpdate(
          { applicationId: application._id },
          {
            $set: {
              membershipType: targetMembershipType,
              role: targetRole,
              status: 'active',
              userId: updatedUser?._id,
            },
          },
          { new: true }
        );

        return res.status(200).json({
          success: true,
          message: `Application is approved with role "${targetRole === 'associate' ? 'Associate Member' : 'Member'}".`,
          applicationId: application.applicationId || application._id.toString(),
          memberId: application.memberId || updatedUser?.memberId,
          alreadyApproved: true,
          emailSent: application.credentialsEmailStatus === 'sent',
          application,
          user: updatedUser,
          member: {
            _id: updatedMember?._id || updatedUser?._id,
            memberId: application.memberId || updatedUser?.memberId,
            name: updatedUser?.name || name,
            email,
            mobile,
            role: targetRole,
            status: 'active',
            approvalStatus: 'approved',
            membershipType: targetMembershipType,
            applicationId: application._id,
            createdAt: updatedMember?.createdAt || application.createdAt,
          },
        });
      }

      // 2. Determine Unique Member ID (Format: NUF-M-0001, NUF-M-0002, etc.)
      let memberId = application.memberId;
      if (!memberId || !memberId.startsWith('NUF-M-')) {
        memberId = await generateMemberId();
      }

      // 3. Generate Temporary Password & Hash with bcrypt
      const tempPassword = generateTempPassword(10);
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(tempPassword, salt);

      // 4. Atomically Create or Update User Account in 'users' collection strictly keyed by applicationId / memberId
      const updatedUser = await User.findOneAndUpdate(
        {
          $or: [
            { applicationId: application._id },
            ...(application.memberId ? [{ memberId: application.memberId }] : []),
          ],
        },
        {
          $set: {
            name,
            email,
            mobile,
            password: hashedPassword,
            role: targetRole,
            status: 'active',
            approvalStatus: 'approved',
            memberId: memberId,
            applicationId: application._id,
            mustChangePassword: true,
          },
        },
        {
          new: true,
          upsert: true,
          setDefaultsOnInsert: true,
          runValidators: true,
        }
      );

      console.log(`Application approved: ${application.applicationId || application._id} as ${targetRole}`);
      console.log(`Member created: ${memberId}, User _id: ${updatedUser._id}, Role: ${updatedUser.role}, ApprovalStatus: ${updatedUser.approvalStatus}`);

      // 5. Update Application Document
      application.status = 'approved';
      application.memberId = memberId;
      application.role = targetRole;
      application.approvalStatus = 'approved';
      application.reviewedAt = new Date();
      application.credentialsEmailStatus = 'pending';
      application.certificateEmailStatus = 'pending';
      if (!application.membershipDetails) application.membershipDetails = {};
      application.membershipDetails.membershipType = targetMembershipType;
      await application.save();

      // 6. Save into dedicated members collection in MongoDB Atlas strictly keyed by applicationId
      let savedMember;
      try {
        savedMember = await Member.findOneAndUpdate(
          { applicationId: application._id },
          {
            $set: {
              memberId,
              applicationId: application._id,
              applicationRefId: application.applicationId || application._id.toString(),
              userId: updatedUser ? updatedUser._id : undefined,
              name,
              email: email.toLowerCase().trim(),
              mobile,
              membershipType: targetMembershipType,
              role: targetRole,
              membershipAmount: application.membershipDetails?.membershipAmount ? Number(application.membershipDetails.membershipAmount) : 200,
              numberOfShares: application.membershipDetails?.numberOfShares || 10,
              shareValue: application.membershipDetails?.shareValue || 10,
              processingFee: application.membershipDetails?.processingFee || 100,
              totalContribution: application.membershipDetails?.totalContribution || 200,
              status: 'active',
              joiningDate: application.reviewedAt || new Date(),
              credentialsEmailStatus: 'pending',
              certificateEmailStatus: 'pending',
              personalDetails: application.personalDetails || {},
              contactDetails: application.contactDetails || {},
              addressDetails: application.addressDetails || {},
              nomineeDetails: application.nomineeDetails || {},
              membershipDetails: application.membershipDetails || {},
              documentDetails: application.documentDetails || {},
              paymentDetails: application.paymentDetails || {},
            },
          },
          { upsert: true, new: true, setDefaultsOnInsert: true }
        );
      } catch (memberColErr) {
        console.error('Error saving Member collection record:', memberColErr.message);
      }

      // 6. Save into dedicated payments collection in MongoDB Atlas strictly keyed by applicationId
      let savedPayment;
      try {
        const appId = application.applicationId || application._id.toString();
        const cleanDigits = appId.replace(/\D/g, '') || null;
        const paymentId = await generatePaymentId(cleanDigits);

        const amount = Number(application.paymentDetails?.amount || application.membershipDetails?.totalContribution || application.totalPaid || 200);
        const paymentMethod = application.paymentDetails?.method || application.paymentMethod || 'UPI (IndusInd Bank QR)';
        const utrNo = application.paymentDetails?.utrNumber || application.utrNo || 'UPI_VERIFIED';
        const receiptUrl = application.paymentDetails?.receiptUrl || application.documentDetails?.paymentReceiptUrl || '';
        const receiptFileName = application.paymentDetails?.receiptFileName || 'Statutory_Payment_Receipt.png';
        const paymentStatus = (application.paymentDetails?.status || 'paid').toLowerCase();

        savedPayment = await Payment.findOneAndUpdate(
          { applicationId: application._id },
          {
            $set: {
              paymentId,
              applicationId: application._id,
              applicationRefId: appId,
              memberId,
              userId: updatedUser ? updatedUser._id : undefined,
              memberName: name,
              email: email.toLowerCase().trim(),
              mobile,
              purpose: 'Statutory Membership & Share Capital (10 Shares)',
              amount,
              paymentMethod,
              status: paymentStatus,
              utrNo,
              transactionId: utrNo !== 'UPI_VERIFIED' ? utrNo : `TXN-${cleanDigits || paymentId.replace(/\D/g, '')}`,
              date: application.paymentDetails?.paidAt || application.reviewedAt || new Date(),
              receiptUrl,
              receiptFileName,
              notes: `Statutory membership subscription for ${name}. Application ${appId} approved by Admin.`,
              history: [
                {
                  field: 'Payment Status',
                  oldValue: 'Pending Approval',
                  newValue: paymentStatus === 'paid' ? 'Paid' : 'Pending',
                  changedAt: application.reviewedAt || new Date(),
                  changedBy: 'Admin (Approval)',
                },
              ],
            },
          },
          { upsert: true, new: true, setDefaultsOnInsert: true }
        );
      } catch (payErr) {
        console.error('Error saving Payment collection record:', payErr.message);
      }

      // 7. Auto-convert any matching Referral in MongoDB to 'Converted'
      try {
        await Referral.updateMany(
          {
            $or: [
              ...(application.referralId ? [{ referralId: application.referralId }] : []),
              { mobile: mobile },
              { email: email.toLowerCase().trim() },
            ],
            status: { $ne: 'Converted' },
          },
          {
            $set: {
              status: 'Converted',
              convertedAt: new Date(),
              notes: `Converted upon statutory approval as Member ${memberId}`,
            },
          }
        );
      } catch (refConvErr) {
        console.error('Notice on referral conversion:', refConvErr.message);
      }

      // 8. Dispatch Credentials Email and separate Membership Certificate Email via Nodemailer ASYNCHRONOUSLY in the background
      // This ensures the Admin Dashboard gets an immediate response (<300ms) without waiting for SMTP network handshake.
      const appIdString = application.applicationId || application._id.toString();
      const targetAppId = application._id;
      const targetEmail = email.toLowerCase().trim();
      const certificateIssueDate = application.reviewedAt || new Date();
      const appSnapshot = application.toObject ? application.toObject() : application;
      const memberSnapshot = savedMember && savedMember.toObject ? savedMember.toObject() : (savedMember || {});

      setImmediate(async () => {
        try {
          console.log(`[Email Dispatch] Triggering background credentials email for ${memberId} (${targetEmail})...`);
          const emailResult = await sendCredentialsEmail({
            email: targetEmail,
            name,
            applicationId: appIdString,
            memberId,
            tempPassword,
          });

          const finalStatus = emailResult && emailResult.success === true ? 'sent' : 'failed';
          await Application.updateOne({ _id: targetAppId }, { $set: { credentialsEmailStatus: finalStatus } }).catch(() => {});
          await Member.updateOne({ applicationId: targetAppId }, { $set: { credentialsEmailStatus: finalStatus } }).catch(() => {});
          console.log(`[Email Dispatch] Status for member ${memberId}: ${finalStatus}`);
        } catch (mailErr) {
          console.error(`[Email Dispatch] Background email failed for ${memberId}:`, mailErr.message);
          await Application.updateOne({ _id: targetAppId }, { $set: { credentialsEmailStatus: 'failed' } }).catch(() => {});
          await Member.updateOne({ applicationId: targetAppId }, { $set: { credentialsEmailStatus: 'failed' } }).catch(() => {});
        }
      });

      setImmediate(async () => {
        try {
          console.log(`[Certificate Email] Triggering separate membership certificate email for ${memberId} (${targetEmail})...`);
          const certResult = await sendMembershipCertificateEmail({
            email: targetEmail,
            name,
            memberId,
            application: appSnapshot,
            member: memberSnapshot,
            issueDate: certificateIssueDate,
          });

          const certStatus = certResult && certResult.success === true ? 'sent' : 'failed';
          await Application.updateOne({ _id: targetAppId }, { $set: { certificateEmailStatus: certStatus } }).catch(() => {});
          await Member.updateOne({ applicationId: targetAppId }, { $set: { certificateEmailStatus: certStatus } }).catch(() => {});
          console.log(`[Certificate Email] Status for member ${memberId}: ${certStatus}`);
        } catch (certErr) {
          console.error(`[Certificate Email] Background certificate email failed for ${memberId}:`, certErr.message);
          await Application.updateOne({ _id: targetAppId }, { $set: { certificateEmailStatus: 'failed' } }).catch(() => {});
          await Member.updateOne({ applicationId: targetAppId }, { $set: { certificateEmailStatus: 'failed' } }).catch(() => {});
        }
      });

      // 9. Sanitized Member & Payment Response returned immediately with updated User document
      const memberResponse = {
        _id: savedMember?._id || updatedUser?._id,
        memberId,
        name,
        email: email.toLowerCase().trim(),
        mobile,
        role: targetRole,
        status: 'active',
        approvalStatus: 'approved',
        membershipType: targetMembershipType,
        applicationId: application._id,
        createdAt: savedMember?.createdAt || new Date(),
      };

      return res.status(200).json({
        success: true,
        message: `Application approved, member account and payment ledger record created successfully as ${targetRole === 'associate' ? 'Associate Member' : 'Member'}. Credentials email dispatched.`,
        applicationId: application.applicationId || application._id.toString(),
        memberId,
        paymentId: savedPayment?.paymentId,
        payment: savedPayment,
        emailSent: true,
        credentialsEmailStatus: application.credentialsEmailStatus || 'pending',
        certificateEmailStatus: application.certificateEmailStatus || 'pending',
        application,
        user: updatedUser,
        member: memberResponse,
      });
    }

    // For rejection or resetting to pending
    application.status = status;
    if (status === 'rejected') {
      application.reviewedAt = new Date();
      application.approvalStatus = 'rejected';

      const applicantEmail = (application.contactDetails?.email || application.email || '').toLowerCase().trim();

      // Deactivate any existing User accounts linked strictly to this application
      await User.updateMany(
        {
          $or: [
            { applicationId: application._id },
            ...(application.memberId ? [{ memberId: application.memberId }] : []),
          ],
        },
        { $set: { status: 'inactive', approvalStatus: 'rejected' } }
      );

      // Deactivate/suspend any Member records linked strictly to this application
      await Member.updateMany(
        {
          $or: [
            { applicationId: application._id },
            ...(application.memberId ? [{ memberId: application.memberId }] : []),
          ],
        },
        { $set: { status: 'suspended' } }
      );
    }

    await application.save();

    const actionText = status === 'rejected' ? 'rejected' : 'updated';

    return res.status(200).json({
      success: true,
      message: `Application ${actionText} successfully`,
      application,
    });
  } catch (error) {
    console.error('Error updating application status:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to update application status',
    });
  }
};

/**
 * Utility helper to save base64 data URLs to disk in uploads/documents
 */
const saveBase64ToFile = (dataUri, prefix = 'doc') => {
  if (!dataUri || typeof dataUri !== 'string' || !dataUri.startsWith('data:')) {
    return dataUri;
  }
  try {
    const matches = dataUri.match(/^data:([A-Za-z0-9\-+\/]+);base64,(.+)$/);
    if (!matches || matches.length !== 3) {
      return dataUri;
    }
    const mimeType = matches[1];
    const base64Data = matches[2];
    const ext = mimeType.includes('pdf')
      ? '.pdf'
      : mimeType.includes('png')
      ? '.png'
      : mimeType.includes('webp')
      ? '.webp'
      : mimeType.includes('svg')
      ? '.svg'
      : '.jpg';
    const filename = `${prefix}-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
    const uploadDir = path.join(__dirname, '../uploads/documents');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    const filePath = path.join(uploadDir, filename);
    fs.writeFileSync(filePath, Buffer.from(base64Data, 'base64'));
    return `/uploads/documents/${filename}`;
  } catch (err) {
    console.error('Error saving base64 to file:', err);
    return dataUri;
  }
};

/**
 * @desc    Update/Edit membership application details (Admin edit API)
 * @route   PUT & PATCH /api/applications/:id
 * @access  Admin
 */
const updateApplication = async (req, res) => {
  try {
    const { id } = req.params;
    const rawBody = req.body || {};

    const parseIfJson = (val) => {
      if (typeof val === 'string') {
        try {
          return JSON.parse(val);
        } catch (e) {
          return val;
        }
      }
      return val;
    };

    const updateData = { ...rawBody };

    // Extract any multipart files uploaded with PUT/PATCH
    const reqFiles = req.files || [];
    const getUploadedFileUrl = (fieldNames = []) => {
      const names = Array.isArray(fieldNames) ? fieldNames : [fieldNames];
      if (Array.isArray(reqFiles)) {
        const found = reqFiles.find((f) => f && names.includes(f.fieldname));
        if (found && found.filename) return `/uploads/documents/${found.filename}`;
      } else if (reqFiles && typeof reqFiles === 'object') {
        for (const name of names) {
          if (Array.isArray(reqFiles[name]) && reqFiles[name][0]?.filename) {
            return `/uploads/documents/${reqFiles[name][0].filename}`;
          }
          if (reqFiles[name]?.filename) {
            return `/uploads/documents/${reqFiles[name].filename}`;
          }
        }
      }
      return null;
    };

    let application = null;
    if (mongoose.Types.ObjectId.isValid(id)) {
      application = await Application.findById(id);
    }
    if (!application) {
      application = await Application.findOne({ applicationId: id });
    }

    if (!application) {
      return res.status(404).json({
        success: false,
        message: 'Application not found',
      });
    }

    // Update personal details
    const personal = parseIfJson(updateData.personalDetails || updateData.personal);
    if (personal && typeof personal === 'object') {
      const current = application.personalDetails?.toObject?.() || application.personalDetails || {};
      application.personalDetails = {
        ...current,
        ...personal,
      };
    }

    // Update contact details
    const contact = parseIfJson(updateData.contactDetails || updateData.contact);
    if (contact && typeof contact === 'object') {
      const current = application.contactDetails?.toObject?.() || application.contactDetails || {};
      application.contactDetails = {
        ...current,
        ...contact,
      };
    }

    // Update address details
    const address = parseIfJson(updateData.addressDetails || updateData.address);
    if (address && typeof address === 'object') {
      const current = application.addressDetails?.toObject?.() || application.addressDetails || {};
      application.addressDetails = {
        ...current,
        ...address,
      };
    }

    // Update nominee details
    const nominee = parseIfJson(updateData.nomineeDetails || updateData.nominee);
    if (nominee && typeof nominee === 'object') {
      const current = application.nomineeDetails?.toObject?.() || application.nomineeDetails || {};
      application.nomineeDetails = {
        ...current,
        ...nominee,
      };
    }

    // Update membership details
    const membership = parseIfJson(updateData.membershipDetails || updateData.shares);
    if (membership && typeof membership === 'object') {
      const current = application.membershipDetails?.toObject?.() || application.membershipDetails || {};
      application.membershipDetails = {
        ...current,
        ...membership,
      };
    }

    // Update document details with base64 conversion & complete alias synchronization
    const docPayload = parseIfJson(updateData.documentDetails || updateData.documents) || {};
    const hasDocUpdates =
      Object.keys(docPayload).length > 0 ||
      reqFiles.length > 0 ||
      updateData.idProofUrl ||
      updateData.addressProofUrl ||
      updateData.photoUrl ||
      updateData.signatureUrl ||
      updateData.doc3_eduCert ||
      updateData.doc4_birthCert ||
      updateData.doc5_utility ||
      updateData.paymentReceiptUrl;

    if (hasDocUpdates) {
      const current = application.documentDetails?.toObject?.() || application.documentDetails || {};

      const fileIdProof = getUploadedFileUrl(['idProof', 'doc2_govId', 'idProofUrl', 'idProofFile']);
      const fileAddress = getUploadedFileUrl(['addressProof', 'addressProofUrl', 'addressProofFile']);
      const filePhoto = getUploadedFileUrl(['photo', 'doc1_photo', 'photoUrl', 'photoFile']);
      const fileSignature = getUploadedFileUrl(['signature', 'signatureUrl', 'signatureFile']);
      const fileDoc3 = getUploadedFileUrl(['doc3_eduCert', 'doc3_eduCertFile']);
      const fileDoc4 = getUploadedFileUrl(['doc4_birthCert', 'doc4_birthCertFile']);
      const fileDoc5 = getUploadedFileUrl(['doc5_utility', 'doc5_utilityFile']);
      const fileReceipt = getUploadedFileUrl(['paymentReceipt', 'receiptFile', 'paymentReceiptUrl']);

      const rawIdProof = fileIdProof || docPayload.idProofUrl || docPayload.idProof || docPayload.doc2_govId || updateData.idProofUrl;
      const rawAddress = fileAddress || docPayload.addressProofUrl || docPayload.addressProof || updateData.addressProofUrl;
      const rawPhoto = filePhoto || docPayload.photoUrl || docPayload.photo || docPayload.doc1_photo || updateData.photoUrl;
      const rawSignature = fileSignature || docPayload.signatureUrl || docPayload.signature || updateData.signatureUrl;
      const rawDoc3 = fileDoc3 || docPayload.doc3_eduCert || updateData.doc3_eduCert;
      const rawDoc4 = fileDoc4 || docPayload.doc4_birthCert || updateData.doc4_birthCert;
      const rawDoc5 = fileDoc5 || docPayload.doc5_utility || updateData.doc5_utility;
      const rawReceipt = fileReceipt || docPayload.paymentReceiptUrl || updateData.paymentReceiptUrl;

      const idProof = rawIdProof !== undefined ? saveBase64ToFile(rawIdProof, 'idProof') : undefined;
      const addressProof = rawAddress !== undefined ? saveBase64ToFile(rawAddress, 'addressProof') : undefined;
      const photo = rawPhoto !== undefined ? saveBase64ToFile(rawPhoto, 'photo') : undefined;
      const signature = rawSignature !== undefined ? saveBase64ToFile(rawSignature, 'signature') : undefined;
      const doc3 = rawDoc3 !== undefined ? saveBase64ToFile(rawDoc3, 'doc3_eduCert') : undefined;
      const doc4 = rawDoc4 !== undefined ? saveBase64ToFile(rawDoc4, 'doc4_birthCert') : undefined;
      const doc5 = rawDoc5 !== undefined ? saveBase64ToFile(rawDoc5, 'doc5_utility') : undefined;
      const receipt = rawReceipt !== undefined ? saveBase64ToFile(rawReceipt, 'paymentReceipt') : undefined;

      const updatedDocs = {
        ...current,
        ...docPayload,
      };

      if (idProof !== undefined) {
        updatedDocs.idProofUrl = idProof;
        updatedDocs.idProof = idProof;
        updatedDocs.idProofFile = idProof;
        updatedDocs.doc2_govId = idProof;
        application.idProofUrl = idProof;
        application.idProof = idProof;
        application.doc2_govId = idProof;
      }
      if (docPayload.idProofType) {
        updatedDocs.idProofType = docPayload.idProofType;
        application.idProofType = docPayload.idProofType;
      }
      if (docPayload.idProofNumber !== undefined) {
        updatedDocs.idProofNumber = String(docPayload.idProofNumber || '').trim();
        application.idProofNumber = updatedDocs.idProofNumber;
      }
      if (addressProof !== undefined) {
        updatedDocs.addressProofUrl = addressProof;
        updatedDocs.addressProof = addressProof;
        updatedDocs.addressProofFile = addressProof;
        application.addressProofUrl = addressProof;
        application.addressProof = addressProof;
      }
      if (docPayload.addressProofType) {
        updatedDocs.addressProofType = docPayload.addressProofType;
        application.addressProofType = docPayload.addressProofType;
      }
      if (docPayload.addressProofNumber !== undefined) {
        updatedDocs.addressProofNumber = String(docPayload.addressProofNumber || '').trim();
        application.addressProofNumber = updatedDocs.addressProofNumber;
      }
      if (photo !== undefined) {
        updatedDocs.photoUrl = photo;
        updatedDocs.photo = photo;
        updatedDocs.photoFile = photo;
        updatedDocs.doc1_photo = photo;
        application.photoUrl = photo;
        application.photo = photo;
        application.doc1_photo = photo;
      }
      if (signature !== undefined) {
        updatedDocs.signatureUrl = signature;
        updatedDocs.signature = signature;
        updatedDocs.signatureFile = signature;
        application.signatureUrl = signature;
        application.signature = signature;
      }
      if (doc3 !== undefined) {
        updatedDocs.doc3_eduCert = doc3;
        application.doc3_eduCert = doc3;
      }
      if (doc4 !== undefined) {
        updatedDocs.doc4_birthCert = doc4;
        application.doc4_birthCert = doc4;
      }
      if (doc5 !== undefined) {
        updatedDocs.doc5_utility = doc5;
        application.doc5_utility = doc5;
      }
      if (receipt !== undefined) {
        updatedDocs.paymentReceiptUrl = receipt;
        application.paymentReceiptUrl = receipt;
        if (application.paymentDetails) application.paymentDetails.receiptUrl = receipt;
        if (application.payment) application.payment.receiptUrl = receipt;
      }

      application.documentDetails = updatedDocs;
      application.documents = updatedDocs;
    }

    // Update payment details
    const payPayload = parseIfJson(updateData.paymentDetails || updateData.payment);
    if (payPayload && typeof payPayload === 'object') {
      const current = application.paymentDetails?.toObject?.() || application.paymentDetails || {};
      application.paymentDetails = {
        ...current,
        ...payPayload,
      };
      application.payment = {
        ...current,
        ...payPayload,
      };
    }

    // Flat fields convenience
    if (updateData.pan) {
      if (!application.personalDetails) application.personalDetails = {};
      application.personalDetails.pan = updateData.pan;
    }
    if (updateData.branch) {
      if (!application.membershipDetails) application.membershipDetails = {};
      application.membershipDetails.branch = updateData.branch;
    }
    if (updateData.introducer) {
      if (!application.membershipDetails) application.membershipDetails = {};
      application.membershipDetails.introducer = updateData.introducer;
    }
    if (updateData.altMobile) {
      if (!application.contactDetails) application.contactDetails = {};
      application.contactDetails.altMobile = updateData.altMobile;
    }

    // If status is provided and valid
    if (updateData.status && ['pending', 'approved', 'rejected', 'correction_required'].includes(updateData.status.toLowerCase())) {
      const newStatus = updateData.status.toLowerCase();
      application.status = newStatus;

      if (newStatus === 'rejected') {
        const applicantEmail = (application.contactDetails?.email || application.email || '').toLowerCase().trim();

        await User.updateMany(
          {
            $or: [
              { applicationId: application._id },
              ...(application.memberId ? [{ memberId: application.memberId }] : []),
            ],
          },
          { $set: { status: 'inactive', approvalStatus: 'rejected' } }
        );

        await Member.updateMany(
          {
            $or: [
              { applicationId: application._id },
              ...(application.memberId ? [{ memberId: application.memberId }] : []),
            ],
          },
          { $set: { status: 'suspended' } }
        );

        // Update matching Referral to Rejected
        await Referral.updateMany(
          {
            $or: [
              ...(application.referralId ? [{ referralId: application.referralId }] : []),
              ...(application.contactDetails?.mobile ? [{ mobile: application.contactDetails.mobile }] : []),
              ...(applicantEmail ? [{ email: applicantEmail }] : []),
            ],
          },
          {
            $set: {
              status: 'Rejected',
              notes: updateData.rejectionReason || 'Application rejected by Admin',
            },
          }
        ).catch(() => {});
      } else if (newStatus === 'approved') {
        const applicantEmail = (application.contactDetails?.email || application.email || '').toLowerCase().trim();
        const applicantMobile = application.contactDetails?.mobile || application.mobile || '';

        await Referral.updateMany(
          {
            $or: [
              ...(application.referralId ? [{ referralId: application.referralId }] : []),
              ...(applicantMobile ? [{ mobile: applicantMobile }] : []),
              ...(applicantEmail ? [{ email: applicantEmail }] : []),
            ],
            status: { $ne: 'Converted' },
          },
          {
            $set: {
              status: 'Converted',
              convertedAt: new Date(),
              notes: 'Application approved by Admin / District',
            },
          }
        ).catch(() => {});
      }
    }

    application.reviewedAt = new Date();
    await application.save();

    // Keep linked User account in sync if member exists
    const linkedUser = await User.findOne({ applicationId: application._id });
    if (linkedUser) {
      const p = application.personalDetails || {};
      const nameParts = [p.title, p.firstName, p.middleName, p.lastName].filter(Boolean);
      if (nameParts.length > 0) linkedUser.name = nameParts.join(' ');
      if (application.contactDetails?.email) linkedUser.email = application.contactDetails.email.toLowerCase();
      if (application.contactDetails?.mobile) linkedUser.mobile = application.contactDetails.mobile;
      if (application.status === 'rejected') linkedUser.status = 'inactive';
      await linkedUser.save();
    }

    return res.status(200).json({
      success: true,
      message: 'Application updated successfully',
      application,
    });
  } catch (error) {
    console.error('Error updating application:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to update application',
    });
  }
};

/**
 * @desc    Upload documents standalone endpoint
 * @route   POST /api/applications/upload-documents
 * @access  Public
 */
const uploadDocuments = async (req, res) => {
  try {
    const rawFiles = req.files || [];
    const uploadedFiles = {};

    const registerFile = (fieldname, file) => {
      if (!file) return;
      const fileUrl = file.filename
        ? `/uploads/documents/${file.filename}`
        : (file.buffer ? `data:${file.mimetype || 'image/jpeg'};base64,${file.buffer.toString('base64')}` : '');
      if (fileUrl) {
        uploadedFiles[fieldname] = fileUrl;
        if (['idProof', 'doc2_govId', 'idProofUrl', 'idProofFile'].includes(fieldname)) {
          uploadedFiles['idProof'] = fileUrl;
          uploadedFiles['doc2_govId'] = fileUrl;
          uploadedFiles['idProofUrl'] = fileUrl;
          uploadedFiles['idProofFile'] = fileUrl;
        }
        if (['addressProof', 'addressProofUrl', 'addressProofFile'].includes(fieldname)) {
          uploadedFiles['addressProof'] = fileUrl;
          uploadedFiles['addressProofUrl'] = fileUrl;
          uploadedFiles['addressProofFile'] = fileUrl;
        }
        if (['doc1_photo', 'photo', 'photoUrl', 'photoFile'].includes(fieldname)) {
          uploadedFiles['photo'] = fileUrl;
          uploadedFiles['doc1_photo'] = fileUrl;
          uploadedFiles['photoUrl'] = fileUrl;
          uploadedFiles['photoFile'] = fileUrl;
        }
        if (['signature', 'signatureUrl', 'signatureFile'].includes(fieldname)) {
          uploadedFiles['signature'] = fileUrl;
          uploadedFiles['signatureUrl'] = fileUrl;
          uploadedFiles['signatureFile'] = fileUrl;
        }
        if (['receiptFile', 'paymentReceipt', 'paymentReceiptUrl'].includes(fieldname)) {
          uploadedFiles['paymentReceipt'] = fileUrl;
          uploadedFiles['receiptFile'] = fileUrl;
          uploadedFiles['paymentReceiptUrl'] = fileUrl;
        }
        if (fieldname === 'doc3_eduCert') uploadedFiles['doc3_eduCert'] = fileUrl;
        if (fieldname === 'doc4_birthCert') uploadedFiles['doc4_birthCert'] = fileUrl;
        if (fieldname === 'doc5_utility') uploadedFiles['doc5_utility'] = fileUrl;
      }
    };

    if (Array.isArray(rawFiles)) {
      rawFiles.forEach((file) => {
        registerFile(file.fieldname, file);
      });
    } else if (rawFiles && typeof rawFiles === 'object') {
      Object.entries(rawFiles).forEach(([fieldname, fileArr]) => {
        const file = Array.isArray(fileArr) ? fileArr[0] : fileArr;
        registerFile(fieldname, file);
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Files uploaded successfully',
      files: uploadedFiles,
    });
  } catch (error) {
    console.error('Error uploading documents:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to upload files',
    });
  }
};

/**
 * @desc    Get real document details for all applications from MongoDB
 * @route   GET /api/applications/documents
 * @access  Public / Admin
 */
const getApplicationDocuments = async (req, res) => {
  try {
    const applications = await Application.find(
      {},
      '_id applicationId memberId applicantName personalDetails contactDetails status submittedAt createdAt documentDetails documents'
    ).sort({ createdAt: -1 }).lean();

    const documentsData = applications.map((app) => {
      const p = app.personalDetails || {};
      const c = app.contactDetails || {};
      const doc = app.documentDetails || app.documents || {};

      const nameParts = [p.title, p.firstName, p.middleName, p.lastName].filter(Boolean);
      const applicantName = nameParts.length > 0 ? nameParts.join(' ') : app.applicantName || 'Applicant';

      const resolvedIdUrl =
        doc.idProofUrl ||
        doc.idProof ||
        doc.doc2_govId ||
        doc.idProofFile ||
        app.idProofUrl ||
        '';

      const resolvedAddrUrl =
        doc.addressProofUrl ||
        doc.addressProof ||
        doc.doc3_addressProof ||
        doc.addressProofFile ||
        app.addressProofUrl ||
        '';

      const resolvedPhotoUrl =
        doc.photoUrl ||
        doc.photo ||
        doc.doc1_photo ||
        doc.photoFile ||
        app.photoUrl ||
        '';

      const resolvedSigUrl =
        doc.signatureUrl ||
        doc.signature ||
        doc.doc4_signature ||
        doc.signatureFile ||
        app.signatureUrl ||
        '';

      const resolvedDoc3Url =
        doc.doc3_eduCert ||
        doc.doc3_eduCertFile ||
        app.doc3_eduCert ||
        (Array.isArray(doc.additionalDocuments)
          ? doc.additionalDocuments.find(d => d.documentType === 'Educational Certificate')?.documentUrl
          : '') ||
        '';

      const resolvedDoc4Url =
        doc.doc4_birthCert ||
        doc.doc4_birthCertFile ||
        app.doc4_birthCert ||
        (Array.isArray(doc.additionalDocuments)
          ? doc.additionalDocuments.find(d => d.documentType === 'Birth / PAN Certificate' || d.documentType === 'Birth Certificate')?.documentUrl
          : '') ||
        '';

      const resolvedDoc5Url =
        doc.doc5_utility ||
        doc.doc5_utilityFile ||
        app.doc5_utility ||
        (Array.isArray(doc.additionalDocuments)
          ? doc.additionalDocuments.find(d => d.documentType === 'Financial / Utility Document' || d.documentType === 'Utility Bill')?.documentUrl
          : '') ||
        '';

      return {
        _id: app._id,
        applicationId: app.applicationId || app._id.toString(),
        memberId: app.memberId || null,
        applicantName,
        email: c.email || '',
        mobile: c.mobile || '',
        status: app.status || 'pending',
        submittedAt: app.submittedAt || app.createdAt,

        // Clean documentDetails without redundant duplicates
        documentDetails: {
          idProofType: doc.idProofType || app.idProofType || 'Aadhaar Card',
          idProofUrl: resolvedIdUrl,
          addressProofType: doc.addressProofType || app.addressProofType || 'Aadhaar Card',
          addressProofUrl: resolvedAddrUrl,
          photoUrl: resolvedPhotoUrl,
          signatureUrl: resolvedSigUrl,
          doc3_eduCert: resolvedDoc3Url,
          doc4_birthCert: resolvedDoc4Url,
          doc5_utility: resolvedDoc5Url,
          additionalDocuments: Array.isArray(doc.additionalDocuments) ? doc.additionalDocuments : [],
        },

        // Pre-extracted list of uploaded documents
        documents: (() => {
          const list = [];
          const defaultVerification = app.status === 'approved' ? 'Verified' : app.status === 'rejected' ? 'Rejected' : 'Pending Verification';

          const idType = (doc.idProofType || app.idProofType || 'Aadhaar Card').trim();
          const addrType = (doc.addressProofType || app.addressProofType || 'Aadhaar Card').trim();
          const isIdAadhaar = idType.toLowerCase().includes('aadhaar');
          const isAddrAadhaar = addrType.toLowerCase().includes('aadhaar');
          const isSameUrl = resolvedIdUrl && resolvedAddrUrl && resolvedIdUrl === resolvedAddrUrl;
          const isCombinedAadhaar = (isIdAadhaar && isAddrAadhaar) || isSameUrl;

          // 1. Primary Government ID Proof / Combined Identity & Address Proof
          if (resolvedIdUrl) {
            list.push({
              id: `${app._id}-idproof`,
              documentType: isCombinedAadhaar ? 'Identity & Address Proof' : 'Primary Government ID Proof',
              documentName: isCombinedAadhaar ? `${idType} (Identity & Address Proof)` : `${idType} (Primary ID Proof)`,
              documentUrl: resolvedIdUrl,
              uploadedAt: app.submittedAt || app.createdAt,
              verificationStatus: defaultVerification,
            });
          }

          // 2. Address Proof Document (only if distinct and not duplicate Aadhaar)
          if (resolvedAddrUrl && !isCombinedAadhaar && resolvedAddrUrl !== resolvedIdUrl) {
            list.push({
              id: `${app._id}-addressproof`,
              documentType: 'Address Proof Document',
              documentName: `${addrType} (Address Proof Document)`,
              documentUrl: resolvedAddrUrl,
              uploadedAt: app.submittedAt || app.createdAt,
              verificationStatus: defaultVerification,
            });
          }

          // 3. Photograph
          if (resolvedPhotoUrl) {
            list.push({
              id: `${app._id}-photo`,
              documentType: 'Photograph',
              documentName: 'Passport Photograph',
              documentUrl: resolvedPhotoUrl,
              uploadedAt: app.submittedAt || app.createdAt,
              verificationStatus: defaultVerification,
            });
          }

          // 4. Signature
          if (resolvedSigUrl) {
            list.push({
              id: `${app._id}-signature`,
              documentType: 'Signature',
              documentName: 'Digital Signature Specimen',
              documentUrl: resolvedSigUrl,
              uploadedAt: app.submittedAt || app.createdAt,
              verificationStatus: defaultVerification,
            });
          }

          // 5. Educational Degree / Certificate
          if (resolvedDoc3Url && !list.some(d => d.id === `${app._id}-edu`)) {
            list.push({
              id: `${app._id}-edu`,
              documentType: 'Educational Certificate',
              documentName: 'Educational Degree / Certificate',
              documentUrl: resolvedDoc3Url,
              uploadedAt: app.submittedAt || app.createdAt,
              verificationStatus: defaultVerification,
            });
          }

          // 6. Birth / PAN / Identity Certificate
          if (resolvedDoc4Url && !list.some(d => d.id === `${app._id}-birth`)) {
            list.push({
              id: `${app._id}-birth`,
              documentType: 'Birth / PAN Certificate',
              documentName: 'Birth / PAN / Identity Certificate',
              documentUrl: resolvedDoc4Url,
              uploadedAt: app.submittedAt || app.createdAt,
              verificationStatus: defaultVerification,
            });
          }

          // 7. Utility Bill / Passbook Document
          if (resolvedDoc5Url && !list.some(d => d.id === `${app._id}-utility`)) {
            list.push({
              id: `${app._id}-utility`,
              documentType: 'Financial / Utility Document',
              documentName: 'Electricity Bill / Bank Passbook',
              documentUrl: resolvedDoc5Url,
              uploadedAt: app.submittedAt || app.createdAt,
              verificationStatus: defaultVerification,
            });
          }

          const receiptUrl = doc.paymentReceiptUrl || app.paymentDetails?.receiptUrl;
          if (receiptUrl && !list.some(d => d.id === `${app._id}-paymentreceipt`)) {
            list.push({
              id: `${app._id}-paymentreceipt`,
              documentType: 'Payment Receipt',
              documentName: '₹200 Statutory Membership Payment Screenshot',
              documentUrl: receiptUrl,
              uploadedAt: app.submittedAt || app.createdAt,
              verificationStatus: defaultVerification,
            });
          }

          if (Array.isArray(doc.additionalDocuments)) {
            doc.additionalDocuments.forEach((addDoc, idx) => {
              const addDocId = addDoc._id ? addDoc._id.toString() : `${app._id}-add-${idx}`;
              if (addDoc.documentUrl && !list.some(d => d.id === addDocId || (d.documentType === addDoc.documentType && d.documentUrl === addDoc.documentUrl))) {
                list.push({
                  id: addDocId,
                  documentType: addDoc.documentType || 'Additional Document',
                  documentName: addDoc.documentName || addDoc.documentType || 'Supporting Document',
                  documentUrl: addDoc.documentUrl,
                  uploadedAt: addDoc.uploadedAt || app.submittedAt || app.createdAt,
                  verificationStatus: defaultVerification,
                });
              }
            });
          }

          return list;
        })(),
      };
    });

    // Provide allDocuments alias on each item for frontend backward compatibility
    documentsData.forEach((item) => {
      item.allDocuments = item.documents;
    });

    return res.status(200).json({
      success: true,
      count: documentsData.length,
      documents: documentsData,
    });
  } catch (error) {
    console.error('Error fetching application documents:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to fetch application documents',
    });
  }
};

/**
 * @desc    Resend member credentials email for an approved application
 * @route   POST /api/applications/:id/resend-credentials
 * @access  Public / Admin
 */
const resendMemberCredentials = async (req, res) => {
  try {
    const { id } = req.params;

    let application = null;
    if (mongoose.Types.ObjectId.isValid(id)) {
      application = await Application.findById(id);
    }
    if (!application) {
      application = await Application.findOne({ applicationId: id });
    }

    if (!application) {
      return res.status(404).json({
        success: false,
        message: 'Application not found',
      });
    }

    if (application.status !== 'approved' || !application.memberId) {
      return res.status(400).json({
        success: false,
        message: 'Cannot resend credentials. Application is not approved yet or has no member ID assigned.',
      });
    }

    const email = (application.contactDetails?.email || '').trim();
    if (!email) {
      application.credentialsEmailStatus = 'failed';
      await application.save();
      return res.status(400).json({
        success: false,
        message: 'Application has no registered contact email.',
      });
    }

    const existingUser = await User.findOne({
      $or: [
        { memberId: application.memberId },
        { applicationId: application._id },
        { email: email.toLowerCase() },
      ],
    });

    if (!existingUser) {
      return res.status(404).json({
        success: false,
        message: `Member account not found for Member ID "${application.memberId}"`,
      });
    }

    // Generate new secure temporary password
    const tempPassword = generateTempPassword(10);
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(tempPassword, salt);

    // Update existing member password
    existingUser.password = hashedPassword;
    existingUser.mustChangePassword = true;
    await existingUser.save();

    const p = application.personalDetails || {};
    const nameParts = [p.title, p.firstName, p.middleName, p.lastName].filter(Boolean);
    const name = nameParts.length > 0 ? nameParts.join(' ') : existingUser.name || 'Member';

    // Safe development log
    console.log(`Resending credentials email for Member: ${application.memberId} (${application.applicationId || application._id})`);

    // Dispatch credentials email
    let emailSent = false;
    let emailError = null;
    try {
      const emailResult = await sendCredentialsEmail({
        email,
        name,
        applicationId: application.applicationId || application._id.toString(),
        memberId: application.memberId,
        tempPassword,
      });

      emailSent = emailResult.success === true;
      if (!emailSent && emailResult.error) {
        emailError = emailResult.error;
      }
    } catch (mailErr) {
      console.error(`Credentials email failed: ${mailErr.message}`);
      emailError = mailErr.message;
    }

    // Update status based on email delivery
    application.credentialsEmailStatus = emailSent ? 'sent' : 'failed';
    await application.save();

    if (!emailSent) {
      return res.status(500).json({
        success: false,
        message: `Failed to dispatch email: ${emailError || 'SMTP Error'}`,
        applicationId: application.applicationId || application._id.toString(),
        memberId: application.memberId,
        credentialsEmailStatus: 'failed',
      });
    }

    return res.status(200).json({
      success: true,
      message: `Credentials email resent successfully to ${email}`,
      applicationId: application.applicationId || application._id.toString(),
      memberId: application.memberId,
      emailSent: true,
      credentialsEmailStatus: 'sent',
    });
  } catch (error) {
    console.error('Error resending credentials:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to resend credentials',
    });
  }
};

/**
 * Shared helper to resolve Application and/or Member by Mongo _id, applicationId, or memberId.
 */
const findApplicationAndMemberById = async (id) => {
  let application = null;
  if (mongoose.Types.ObjectId.isValid(id)) {
    application = await Application.findById(id);
  }
  if (!application) {
    application = await Application.findOne({
      $or: [{ applicationId: id }, { memberId: id }],
    });
  }

  let member = null;
  if (application) {
    member = await Member.findOne({
      $or: [
        { applicationId: application._id },
        ...(application.memberId ? [{ memberId: application.memberId }] : []),
      ],
    });
  } else {
    member = await Member.findOne({
      $or: [
        ...(mongoose.Types.ObjectId.isValid(id) ? [{ _id: id }] : []),
        { memberId: id },
        { applicationRefId: id },
      ],
    });
    if (member && member.applicationId) {
      application = await Application.findById(member.applicationId);
    }
  }

  return { application, member };
};

/**
 * @desc    Generate and stream Membership Certificate PDF for inline preview/print or download
 * @route   GET /api/applications/:id/membership-certificate?download=1
 * @access  Admin
 */
const getMembershipCertificatePdf = async (req, res) => {
  try {
    const { id } = req.params;
    const isDownload = req.query.download === '1' || req.query.download === 'true';

    const { application, member } = await findApplicationAndMemberById(id);

    if (!application && !member) {
      return res.status(404).json({
        success: false,
        message: 'Application or member record not found',
      });
    }

    const memberId = application?.memberId || member?.memberId;
    if ((application && application.status !== 'approved') || !memberId) {
      return res.status(400).json({
        success: false,
        message: 'Membership certificate is only available for approved members with a Member ID.',
      });
    }

    const appObj = application ? (application.toObject ? application.toObject() : application) : {};
    const memberObj = member ? (member.toObject ? member.toObject() : member) : {};
    const p = memberObj.personalDetails || appObj.personalDetails || {};
    const nameParts = [p.title, p.firstName, p.middleName, p.lastName].filter(Boolean);
    const name = nameParts.length > 0 ? nameParts.join(' ') : memberObj.name || appObj.applicantName || 'Member';

    const { buffer, fileName } = await generateMembershipCertificatePdf({
      application: appObj,
      member: memberObj,
      memberId,
      name,
      issueDate: appObj.reviewedAt || memberObj.joiningDate || new Date(),
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${isDownload ? 'attachment' : 'inline'}; filename="${fileName}"`
    );
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Length', buffer.length);
    return res.status(200).send(buffer);
  } catch (error) {
    console.error('Error generating membership certificate PDF:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to generate membership certificate PDF',
    });
  }
};

/**
 * @desc    Resend membership certificate email for an approved application/member
 * @route   POST /api/applications/:id/resend-certificate
 * @access  Admin
 */
const resendMembershipCertificate = async (req, res) => {
  try {
    const { id } = req.params;

    const { application, member } = await findApplicationAndMemberById(id);

    if (!application && !member) {
      return res.status(404).json({
        success: false,
        message: 'Application or member record not found',
      });
    }

    const memberId = application?.memberId || member?.memberId;
    if ((application && application.status !== 'approved') || !memberId) {
      return res.status(400).json({
        success: false,
        message: 'Cannot resend certificate. Application is not approved yet or has no member ID assigned.',
      });
    }

    const email = (
      application?.contactDetails?.email ||
      member?.email ||
      application?.email ||
      ''
    ).trim();

    if (!email) {
      if (application) {
        application.certificateEmailStatus = 'failed';
        await application.save();
      }
      if (member) {
        member.certificateEmailStatus = 'failed';
        await member.save();
      }
      return res.status(400).json({
        success: false,
        message: 'Member has no registered contact email.',
      });
    }

    const appObj = application ? (application.toObject ? application.toObject() : application) : {};
    const memberObj = member ? (member.toObject ? member.toObject() : member) : {};
    const p = memberObj.personalDetails || appObj.personalDetails || {};
    const nameParts = [p.title, p.firstName, p.middleName, p.lastName].filter(Boolean);
    const name = nameParts.length > 0 ? nameParts.join(' ') : memberObj.name || appObj.applicantName || 'Member';
    const appIdStr = appObj.applicationId || memberObj.applicationRefId || (appObj._id ? appObj._id.toString() : id);

    console.log(`Resending membership certificate email for Member: ${memberId} (${appIdStr})`);

    let emailSent = false;
    let emailError = null;
    let certificateNo = `MC-${memberId}`;
    try {
      const certResult = await sendMembershipCertificateEmail({
        email,
        name,
        memberId,
        application: appObj,
        member: memberObj,
        issueDate: appObj.reviewedAt || memberObj.joiningDate || new Date(),
      });

      emailSent = certResult.success === true;
      if (certResult.certificateNo) certificateNo = certResult.certificateNo;
      if (!emailSent && certResult.error) {
        emailError = certResult.error;
      }
    } catch (mailErr) {
      console.error(`Membership certificate email failed: ${mailErr.message}`);
      emailError = mailErr.message;
    }

    const certStatus = emailSent ? 'sent' : 'failed';
    if (application) {
      application.certificateEmailStatus = certStatus;
      await application.save().catch(() => {});
    }
    if (member) {
      member.certificateEmailStatus = certStatus;
      await member.save().catch(() => {});
    }

    if (!emailSent) {
      return res.status(500).json({
        success: false,
        message: `Failed to dispatch certificate email: ${emailError || 'SMTP Error'}`,
        applicationId: appIdStr,
        memberId,
        certificateNo,
        certificateEmailStatus: 'failed',
      });
    }

    return res.status(200).json({
      success: true,
      message: `Membership certificate email resent successfully to ${email}`,
      applicationId: appIdStr,
      memberId,
      certificateNo,
      emailSent: true,
      certificateEmailStatus: 'sent',
    });
  } catch (error) {
    console.error('Error resending membership certificate:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to resend membership certificate',
    });
  }
};

/**
 * @desc    Serve document file directly through API (bypasses web server static rewrite issues)
 * @route   GET /api/applications/files/:filename
 * @access  Public
 */
const serveDocumentFile = (req, res) => {
  try {
    const rawParam = req.params.filename || '';
    let filename = '';
    try {
      filename = path.basename(decodeURIComponent(rawParam));
    } catch {
      filename = path.basename(rawParam);
    }
    if (!filename) {
      return res.status(400).json({ success: false, message: 'Filename is required' });
    }

    let filePath = path.join(__dirname, '../uploads/documents', filename);
    if (!fs.existsSync(filePath)) {
      filePath = path.join(__dirname, '../uploads', filename);
    }

    // Resilient fallback for space vs hyphen variants (e.g. "receipt-NUF 1036-payment.svg" <-> "receipt-NUF-1036-payment.svg")
    if (!fs.existsSync(filePath)) {
      const hyphenName = filename.replace(/\s+/g, '-');
      const hyphenPath = path.join(__dirname, '../uploads/documents', hyphenName);
      if (fs.existsSync(hyphenPath)) {
        filePath = hyphenPath;
      }
    }

    if (!fs.existsSync(filePath)) {
      const spaceName = filename.replace(/-/g, ' ');
      const spacePath = path.join(__dirname, '../uploads/documents', spaceName);
      if (fs.existsSync(spacePath)) {
        filePath = spacePath;
      }
    }

    // Dynamic generation fallback for any requested NUF receipt SVG template
    if (!fs.existsSync(filePath) && filename.toLowerCase().endsWith('.svg') && filename.toLowerCase().includes('receipt')) {
      const match = filename.match(/NUF[ -]?([0-9]+)/i);
      const targetNum = match ? match[1] : '1036';
      const templatePath = path.join(__dirname, '../uploads/documents/receipt-NUF-1055-payment.svg');
      if (fs.existsSync(templatePath)) {
        try {
          let svgContent = fs.readFileSync(templatePath, 'utf8');
          svgContent = svgContent.replace(/NUF-1055/g, `NUF-${targetNum}`)
                                 .replace(/1055/g, targetNum);
          const generatedPath = path.join(__dirname, '../uploads/documents', `receipt-NUF-${targetNum}-payment.svg`);
          fs.writeFileSync(generatedPath, svgContent, 'utf8');
          filePath = generatedPath;
        } catch (genErr) {
          console.warn('Failed to auto-generate receipt SVG:', genErr);
        }
      }
    }

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({
        success: false,
        message: 'Document file not found on server',
      });
    }

    const ext = path.extname(filename).toLowerCase();
    const mimeTypes = {
      '.pdf': 'application/pdf',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
      '.gif': 'image/gif',
      '.svg': 'image/svg+xml',
    };

    const contentType = mimeTypes[ext] || 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    return res.sendFile(filePath);
  } catch (error) {
    console.error('Error streaming document file:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve document file',
    });
  }
};

/**
 * @desc    Delete an application (supports rejected and pending applications)
 * @route   DELETE /api/applications/:id
 * @access  Private (Admin)
 */
const deleteApplication = async (req, res) => {
  try {
    const { id } = req.params;
    if (!id) {
      return res.status(400).json({ success: false, message: 'Application ID is required' });
    }

    let application = null;
    if (mongoose.Types.ObjectId.isValid(id)) {
      application = await Application.findById(id);
    }
    if (!application) {
      application = await Application.findOne({ applicationId: id });
    }
    if (!application) {
      application = await Application.findOne({ applicationNumber: id });
    }

    if (!application) {
      return res.status(404).json({ success: false, message: 'Application not found' });
    }

    // Safety guard: Protect approved members from accidental deletion
    if (application.status === 'approved') {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete an Approved member application directly. Please suspend or revoke membership first.',
      });
    }

    const appId = application._id;
    const appStrId = application.applicationId;

    // Clean up any associated payment records linked to this application
    await Payment.deleteMany({
      $or: [
        { applicationId: appId },
        ...(appStrId ? [{ applicationRefId: appStrId }] : []),
      ],
    }).catch((err) => console.warn('Payment delete notice:', err.message));

    // Clean up any referral records linked to this application
    await Referral.deleteMany({
      $or: [
        { applicationId: appId },
        ...(appStrId ? [{ applicationId: appStrId }] : []),
        ...(application.mobile ? [{ referredUserMobile: application.mobile }] : []),
      ],
    }).catch((err) => console.warn('Referral delete notice:', err.message));

    // Remove any orphaned Member documents created during sync (except active members)
    await Member.deleteMany({
      $or: [
        { applicationId: appId },
        ...(appStrId ? [{ applicationRefId: appStrId }, { memberId: appStrId }] : []),
      ],
      status: { $ne: 'active' },
    }).catch((err) => console.warn('Member delete notice:', err.message));

    // Delete the application document from MongoDB
    await Application.deleteOne({ _id: appId });

    return res.status(200).json({
      success: true,
      message: `Application ${appStrId || id} was deleted successfully.`,
      deletedId: appId,
      applicationId: appStrId,
    });
  } catch (error) {
    console.error('Error deleting application:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to delete application',
    });
  }
};

module.exports = {
  createApplication,
  getApplications,
  updateApplicationStatus,
  updateApplication,
  getApplicationDocuments,
  uploadDocuments,
  resendMemberCredentials,
  resendMembershipCertificate,
  getMembershipCertificatePdf,
  serveDocumentFile,
  deleteApplication,
};



