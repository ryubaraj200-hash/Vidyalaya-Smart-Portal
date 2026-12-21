import { getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  DEFAULT_SCHOOL_PROFILE,
  GENERATED_IMAGES,
} from '../constants/school';
import { auth, sanitizeDocId, schoolDoc } from './firebase';

async function safeSeedDoc(
  colName: string,
  id: string,
  data: Record<string, unknown>,
  hasCreatedBy = true
) {
  const ref = schoolDoc(colName, id);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    const prev = snap.data();
    const payload: Record<string, unknown> = {
      ...data,
      createdAt: prev.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (hasCreatedBy && prev.createdBy) {
      payload.createdBy = prev.createdBy;
    }
    if ('senderUid' in data && prev.senderUid) {
      payload.senderUid = prev.senderUid;
    }
    await setDoc(ref, payload);
  } else {
    await setDoc(ref, {
      ...data,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
}

export async function seedSampleSchoolData(): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required to load sample data.');

  const uid = user.uid;
  const userName = user.displayName || 'School Administrator';

  // 1. School Profile
  await safeSeedDoc(
    'schoolProfile',
    'main',
    {
      ...DEFAULT_SCHOOL_PROFILE,
      updatedBy: uid,
    },
    false
  );

  // 2. Staff & SMC/PTA
  const staffMembers = [
    {
      id: 'staff_ht_01',
      category: 'teacher',
      fullName: 'Ram Prasad Rai',
      fullNameNp: 'राम प्रसाद राई',
      gender: 'Male',
      caste: 'Adibasi/Janajati',
      mobile: '9841002211',
      email: 'headteacher@himalayaschool.edu.np',
      designation: 'Head Teacher (प्रधानाध्यापक)',
      level: 'Secondary 9-10 (मावि)',
      postType: 'Permanent (स्थायी)',
      sheetrollNo: 'SR-2061-014',
      licenseNo: 'SEC-00412',
      qualification: 'M.Ed (Administration)',
      tpdTraining: 'Completed (30 Days)',
      assignedClassTeacher: 'Class 10',
      teachingClasses: ['Class 9', 'Class 10'],
      teachingSubjects: ['अंग्रेजी (English)', 'सामाजिक (Social Studies)'],
    },
    {
      id: 'staff_tc_02',
      category: 'teacher',
      fullName: 'Sita Sharma',
      fullNameNp: 'सीता शर्मा',
      gender: 'Female',
      caste: 'Brahmin',
      mobile: '9842113344',
      email: 'sita.sharma@himalayaschool.edu.np',
      designation: 'Senior Teacher',
      level: 'Secondary 9-10 (मावि)',
      postType: 'Permanent (स्थायी)',
      sheetrollNo: 'SR-2068-052',
      licenseNo: 'SEC-00984',
      qualification: 'M.Sc / B.Ed',
      tpdTraining: 'Completed (30 Days)',
      assignedClassTeacher: 'Class 8',
      teachingClasses: ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'],
      teachingSubjects: ['गणित (Mathematics)', 'विज्ञान (Science)'],
    },
    {
      id: 'staff_tc_03',
      category: 'teacher',
      fullName: 'Pemba Sherpa',
      fullNameNp: 'पेम्बा शेर्पा',
      gender: 'Male',
      caste: 'Adibasi/Janajati',
      mobile: '9851224455',
      email: 'pemba@himalayaschool.edu.np',
      designation: 'Basic Level Teacher',
      level: 'Basic 6-8 (निमावि)',
      postType: 'Rahat (राहत)',
      sheetrollNo: 'RH-2075-119',
      licenseNo: 'BAS-02114',
      qualification: 'B.Ed (Nepali)',
      tpdTraining: 'Phase 2 Complete',
      assignedClassTeacher: 'Class 5',
      teachingClasses: ['Class 4', 'Class 5', 'Class 6'],
      teachingSubjects: ['नेपाली (Nepali)', 'स्थानीय विषय (Local Curriculum)'],
    },
    {
      id: 'staff_tc_04',
      category: 'teacher',
      fullName: 'Bina Bishwakarma',
      fullNameNp: 'बिना विश्वकर्मा',
      gender: 'Female',
      caste: 'Dalit',
      mobile: '9860335566',
      email: 'bina.bk@himalayaschool.edu.np',
      designation: 'Primary Teacher',
      level: 'Basic 1-5 (प्रावि)',
      postType: 'Grant (अनुदान)',
      sheetrollNo: 'GR-2078-033',
      licenseNo: 'PRI-03812',
      qualification: '+2 Education',
      tpdTraining: 'Phase 1 Complete',
      assignedClassTeacher: 'Class 1',
      teachingClasses: ['ECD', 'Class 1', 'Class 2', 'Class 3'],
      teachingSubjects: ['नेपाली (Nepali)', 'स्वास्थ्य (Health & PE)'],
    },
    {
      id: 'staff_smc_01',
      category: 'smc',
      fullName: 'Gajendra Bahadur Rai',
      fullNameNp: 'गजेन्द्र बहादुर राई',
      gender: 'Male',
      caste: 'Adibasi/Janajati',
      mobile: '9841778899',
      designation: 'Chairperson (अध्यक्ष)',
      qualification: 'B.A.',
    },
    {
      id: 'staff_smc_02',
      category: 'smc',
      fullName: 'Kamala Thapa Magar',
      fullNameNp: 'कमला थापा मगर',
      gender: 'Female',
      caste: 'Adibasi/Janajati',
      mobile: '9842889900',
      designation: 'Female Member (महिला सदस्य)',
      qualification: 'SEE',
    },
    {
      id: 'staff_pta_01',
      category: 'pta',
      fullName: 'Hari Prasad Adhikari',
      fullNameNp: 'हरि प्रसाद अधिकारी',
      gender: 'Male',
      caste: 'Brahmin',
      mobile: '9852001122',
      designation: 'PTA Chairperson (शि.अ.सं. अध्यक्ष)',
      qualification: 'I.Com',
    },
  ];

  for (const s of staffMembers) {
    const { id, ...rest } = s;
    await safeSeedDoc('staff', id, {
      ...rest,
      createdBy: uid,
      visibility: 'school',
    });
  }

  // 3. Student Demographics (ECD to Class 10)
  const demoRows = [
    { grade: 'ECD', orderIndex: 0, girls: 14, boys: 13, janajati: 14, dalit: 4, brahmin: 3, chhetri: 4, others: 2 },
    { grade: 'Class 1', orderIndex: 1, girls: 15, boys: 14, janajati: 15, dalit: 5, brahmin: 3, chhetri: 5, others: 1 },
    { grade: 'Class 2', orderIndex: 2, girls: 16, boys: 13, janajati: 14, dalit: 4, brahmin: 4, chhetri: 5, others: 2 },
    { grade: 'Class 3', orderIndex: 3, girls: 14, boys: 15, janajati: 16, dalit: 3, brahmin: 3, chhetri: 6, others: 1 },
    { grade: 'Class 4', orderIndex: 4, girls: 17, boys: 16, janajati: 17, dalit: 5, brahmin: 4, chhetri: 5, others: 2 },
    { grade: 'Class 5', orderIndex: 5, girls: 18, boys: 15, janajati: 18, dalit: 4, brahmin: 4, chhetri: 5, others: 2 },
    { grade: 'Class 6', orderIndex: 6, girls: 19, boys: 17, janajati: 19, dalit: 5, brahmin: 4, chhetri: 6, others: 2 },
    { grade: 'Class 7', orderIndex: 7, girls: 18, boys: 18, janajati: 18, dalit: 4, brahmin: 5, chhetri: 7, others: 2 },
    { grade: 'Class 8', orderIndex: 8, girls: 21, boys: 19, janajati: 21, dalit: 5, brahmin: 5, chhetri: 7, others: 2 },
    { grade: 'Class 9', orderIndex: 9, girls: 20, boys: 18, janajati: 19, dalit: 4, brahmin: 6, chhetri: 7, others: 2 },
    { grade: 'Class 10', orderIndex: 10, girls: 22, boys: 19, janajati: 21, dalit: 5, brahmin: 6, chhetri: 7, others: 2 },
  ];

  for (const row of demoRows) {
    const id = sanitizeDocId(`demo_${row.grade.toLowerCase()}`);
    await safeSeedDoc('studentDemographics', id, {
      ...row,
      academicYearBs: '2083',
      createdBy: uid,
      visibility: 'school',
    });
  }

  // 4. Individual Students (for QR ID Cards & Class 8 & Class 10 Registers)
  const sampleStudents = [
    { id: 'stu_801', studentCode: 'HSS-2083-801', fullName: 'Aarav Rai', fullNameNp: 'आरव राई', grade: 'Class 8', rollNo: 1, gender: 'Boy', caste: 'Adibasi/Janajati', guardianName: 'Kiran Rai', guardianMobile: '9841223301' },
    { id: 'stu_802', studentCode: 'HSS-2083-802', fullName: 'Sushma Gurung', fullNameNp: 'सुष्मा गुरुङ', grade: 'Class 8', rollNo: 2, gender: 'Girl', caste: 'Adibasi/Janajati', guardianName: 'Prem Gurung', guardianMobile: '9841223302' },
    { id: 'stu_803', studentCode: 'HSS-2083-803', fullName: 'Prakash BK', fullNameNp: 'प्रकाश वि.क.', grade: 'Class 8', rollNo: 3, gender: 'Boy', caste: 'Dalit', guardianName: 'Bikram BK', guardianMobile: '9841223303' },
    { id: 'stu_804', studentCode: 'HSS-2083-804', fullName: 'Anisha Acharya', fullNameNp: 'अनिशा आचार्य', grade: 'Class 8', rollNo: 4, gender: 'Girl', caste: 'Brahmin', guardianName: 'Dipak Acharya', guardianMobile: '9841223304' },
    { id: 'stu_805', studentCode: 'HSS-2083-805', fullName: 'Rohan Chhetri', fullNameNp: 'रोहन क्षेत्री', grade: 'Class 8', rollNo: 5, gender: 'Boy', caste: 'Chhetri', guardianName: 'Suman Chhetri', guardianMobile: '9841223305' },
    { id: 'stu_1001', studentCode: 'HSS-2083-1001', fullName: 'Nisha Tamang', fullNameNp: 'निशा तामाङ', grade: 'Class 10', rollNo: 1, gender: 'Girl', caste: 'Adibasi/Janajati', guardianName: 'Raju Tamang', guardianMobile: '9851223311' },
    { id: 'stu_1002', studentCode: 'HSS-2083-1002', fullName: 'Bibek Karki', fullNameNp: 'विवेक कार्की', grade: 'Class 10', rollNo: 2, gender: 'Boy', caste: 'Chhetri', guardianName: 'Mohan Karki', guardianMobile: '9851223312' },
    { id: 'stu_1003', studentCode: 'HSS-2083-1003', fullName: 'Puja Pariyar', fullNameNp: 'पूजा परियार', grade: 'Class 10', rollNo: 3, gender: 'Girl', caste: 'Dalit', guardianName: 'Surya Pariyar', guardianMobile: '9851223313' },
  ];

  for (const stu of sampleStudents) {
    const { id, ...rest } = stu;
    await safeSeedDoc('students', id, {
      ...rest,
      academicYearBs: '2083',
      createdBy: uid,
      visibility: 'school',
    });
  }

  // 5. Monthly Attendance sample for Class 8 Baisakh 2083
  const baseDays: Record<string, string> = {
    '1': 'H',
    '2': 'P',
    '3': 'P',
    '4': 'P',
    '5': 'P',
    '6': 'H',
    '7': 'P',
    '8': 'P',
    '9': 'P',
  };
  for (const stu of sampleStudents.filter((s) => s.grade === 'Class 8')) {
    const attDays = { ...baseDays };
    if (stu.rollNo === 3) attDays['5'] = 'A';
    if (stu.rollNo === 4) attDays['8'] = 'L';
    const attId = sanitizeDocId(`${stu.id}_2083_Baisakh`);
    await safeSeedDoc('attendance', attId, {
      studentId: stu.id,
      studentName: stu.fullName,
      grade: stu.grade,
      yearBs: '2083',
      monthBs: 'Baisakh (बैशाख)',
      days: attDays,
      lastScanTime: '09:42 AM',
      isLocked: false,
      createdBy: uid,
      visibility: 'school',
    });
  }

  // 6. Official Letters (Module 2)
  await safeSeedDoc('letters', 'letter_notice_01', {
    patraSankhya: '2083/084',
    chalaniNo: '104',
    dateBs: '2083/01/05',
    recipient: 'समस्त अभिभावकज्यूहरू तथा विद्यार्थीहरू,\nश्री हिमालय माध्यमिक विद्यालय।',
    subject: 'नयाँ शैक्षिक सत्र २०८३ सुरुवात सम्बन्धी सूचना',
    body: `उपरोक्त सम्बन्धमा यस श्री हिमालय माध्यमिक विद्यालयको शैक्षिक वर्ष २०८३ को पठनपाठन मिति २०८३/०१/०७ गते बिहान १०:०० बजेदेखि नियमित रूपमा सञ्चालन हुने व्यहोरा सम्बन्धित सबैमा जानकारी गराइन्छ।\n\nसम्पूर्ण विद्यार्थीहरूलाई समयमै विद्यालय पोसाक तथा पाठ्यपुस्तक सहित उपस्थित हुन अनुरोध गरिन्छ।`,
    templateType: 'Notice',
    fiscalYearBs: '2083/84',
    isFinalized: false,
    createdBy: uid,
    createdByName: userName,
    visibility: 'school',
  });

  await safeSeedDoc('letters', 'letter_minute_01', {
    patraSankhya: '2083/084',
    chalaniNo: '105',
    dateBs: '2083/01/08',
    recipient: 'विद्यालय व्यवस्थापन समिति तथा शिक्षक अभिभावक संघ बैठक निर्णय',
    subject: 'QR हाजिरी प्रणाली र शैक्षिक सुधार योजना (SIP) अनुमोदन',
    body: `मिति २०८३/०१/०८ गते विद्यालय व्यवस्थापन समितिका अध्यक्ष श्री गजेन्द्र बहादुर राईज्यूको अध्यक्षतामा बसेको बैठकले निम्न निर्णयहरू सर्वसम्मत पारित गर्यो:\n\n१. शैक्षिक सत्र २०८३ देखि कक्षागत QR डिजिटल हाजिरी प्रणाली लागू गर्ने।\n२. शिक्षा ऐन २०२८ तथा शिक्षा नियमावली २०५९ अनुरूप अद्यावधिक विद्यालय सुधार योजना (SIP) अनुमोदन गर्ने।\n३. विज्ञान तथा कम्प्युटर प्रयोगशालाको मर्मत तथा स्तरोन्नतिका लागि पालिकामा प्रस्ताव पेश गर्ने।`,
    templateType: 'Meeting Minute',
    fiscalYearBs: '2083/84',
    isFinalized: true,
    createdBy: uid,
    createdByName: userName,
    visibility: 'school',
  });

  // 7. SIP Sections & Action Plan (Module 3)
  const sipSections = [
    {
      id: 'sip_intro',
      sectionKey: 'introduction',
      titleNp: '१. विद्यालयको परिचय र पृष्ठभूमि',
      titleEn: '1. Introduction & School Context',
      content: 'नेपालको शिक्षा ऐन २०२८ र शिक्षा नियमावली २०५९ को प्रावधान अनुरूप श्री हिमालय माध्यमिक विद्यालय (IEMIS: 140120045) ले स्थानीय समुदाय, वि.व्य.स., शि.अ.सं. र शिक्षकहरूको साझा प्रयासमा गुणस्तरीय, समावेशी र प्रविधिमैत्री शिक्षा प्रदान गर्दै आएको छ। शैक्षिक वर्ष २०८३ को विद्यालय सुधार योजना (SIP) ले सिकाइ उपलब्धि वृद्धि, भौतिक पूर्वाधार सुदृढीकरण र डिजिटल व्यवस्थापनलाई प्रमुख प्राथमिकतामा राखेको छ।',
      orderIndex: 1,
    },
    {
      id: 'sip_status',
      sectionKey: 'status',
      titleNp: '२. वर्तमान अवस्था तथा चुनौतीहरू',
      titleEn: '2. Current Status & Infrastructure Gaps',
      content: 'हाल विद्यालयमा ४ वटा भवन (२ RCC, २ अर्ध-पक्की), १४ कक्षाकोठा, विज्ञान प्रयोगशाला, पुस्तकालय तथा १८ वटा चालु कम्प्युटर रहेका छन्। यद्यपि उच्च माध्यमिक कक्षाका लागि स्मार्ट बोर्ड विस्तार, दिवा खाजा व्यवस्थापन भान्सा सुधार र नियमित इन्टरनेट ब्याकअप सुदृढीकरण आवश्यक देखिएको छ।',
      orderIndex: 2,
    },
    {
      id: 'sip_goals',
      sectionKey: 'goals',
      titleNp: '३. लक्ष्य र उद्देश्यहरू',
      titleEn: '3. Strategic Goals & Objectives',
      content: '• कक्षा १–१० सम्म विद्यार्थी नियमित उपस्थिति दर ९२% भन्दा माथि पुर्‍याउने।\n• SEE तथा आधारभूत तह (कक्षा ८) को औसत सिकाइ उपलब्धि १०% ले वृद्धि गर्ने।\n• पूर्ण अपांगतामैत्री र महिनावारी स्वच्छतामैत्री विद्यालय वातावरण कायम राख्ने।\n• अभिभावक, वि.व्य.स. र शिक्षकबीच पारदर्शी डिजिटल सञ्चार कायम गर्ने।',
      orderIndex: 3,
    },
    {
      id: 'sip_monitoring',
      sectionKey: 'monitoring',
      titleNp: '४. अनुगमन तथा मूल्यांकन संयन्त्र',
      titleEn: '4. Monitoring & Evaluation Framework',
      content: 'विद्यालय सुधार योजनाको अर्धवार्षिक र वार्षिक समीक्षा प्रधानाध्यापक, वि.व्य.स., शि.अ.सं. तथा सामाजिक परीक्षण समितिको संयुक्त बैठकबाट गरिनेछ। QR हाजिरी प्रतिवेदन, त्रैमासिक नतिजा विश्लेषण र बजेट खर्चको पारदर्शी प्रतिवेदन पालिकाको शिक्षा शाखामा पेश गरिनेछ।',
      orderIndex: 4,
    },
  ];

  for (const sec of sipSections) {
    const { id, ...rest } = sec;
    await safeSeedDoc('sipPlans', id, {
      ...rest,
      isFinalized: false,
      academicYearBs: '2083',
      createdBy: uid,
      visibility: 'school',
    });
  }

  const sipActions = [
    {
      id: 'sip_act_01',
      pillar: 'Quality Learning (गुणस्तरीय सिकाइ)',
      activity: 'Remedial Coaching for Grade 8 & 10 Science/Math',
      indicator: 'Avg score increase by 10%',
      timeline: 'Shrawan – Chaitra 2083',
      responsible: 'Sita Sharma (Math/Sci)',
      budgetNpr: 125000,
      fundingSource: 'Palika Conditional Grant',
      status: 'In Progress',
    },
    {
      id: 'sip_act_02',
      pillar: 'Digital Infrastructure (सूचना प्रविधि)',
      activity: 'Smart Board & UPS Installation for 2 Classrooms',
      indicator: '2 new classrooms equipped',
      timeline: 'Bhadra – Mangsir 2083',
      responsible: 'Head Teacher & SMC',
      budgetNpr: 280000,
      fundingSource: 'Provincial ICT Grant',
      status: 'Planned',
    },
    {
      id: 'sip_act_03',
      pillar: 'WASH & Inclusion (सरसफाइ र समावेशिता)',
      activity: 'Menstrual Hygiene Pad Vending & Refill Stock',
      indicator: '100% girl students covered',
      timeline: 'Year-round 2083/84',
      responsible: 'Bina Bishwakarma',
      budgetNpr: 65000,
      fundingSource: 'School Internal / Palika',
      status: 'Completed',
    },
  ];

  for (const act of sipActions) {
    const { id, ...rest } = act;
    await safeSeedDoc('sipActions', id, {
      ...rest,
      createdBy: uid,
      visibility: 'school',
    });
  }

  // 8. Gallery & Showcase Plates (Module 5)
  const galleryItems = [
    {
      id: 'gal_campus',
      albumName: 'School Campus 2083',
      plateType: 'photo',
      title: 'Morning Assembly Courtyard',
      caption: 'Panoramic view of Shree Himalaya Secondary School campus framed by the Himalayan foothills.',
      mediaUrl: GENERATED_IMAGES.campus,
      dateBs: '2083/01/02',
      highlights: '',
    },
    {
      id: 'gal_lab',
      albumName: 'STEM & Laboratories',
      plateType: 'photo',
      title: 'Science Lab Practical Session',
      caption: 'Secondary students performing microscopy and chemistry titration experiments.',
      mediaUrl: GENERATED_IMAGES.scienceLab,
      dateBs: '2083/01/11',
      highlights: '',
    },
    {
      id: 'gal_sports',
      albumName: 'Annual Sports Meet',
      plateType: 'photo',
      title: 'Inter-House Athletics Track',
      caption: 'Students competing during the annual district-level school sports week.',
      mediaUrl: GENERATED_IMAGES.sportsDay,
      dateBs: '2082/11/18',
      highlights: '',
    },
    {
      id: 'gal_library',
      albumName: 'Academic Spaces',
      plateType: 'photo',
      title: 'Digital & Print Reading Library',
      caption: 'Modern wooden library supporting NEP curriculum and self-directed study.',
      mediaUrl: GENERATED_IMAGES.library,
      dateBs: '2083/01/06',
      highlights: '',
    },
    {
      id: 'gal_cultural',
      albumName: 'Annual Day Celebration',
      plateType: 'photo',
      title: 'Marigold Cultural Heritage Stage',
      caption: 'Students performing traditional Nepali folk dances during the 48th Anniversary Day.',
      mediaUrl: GENERATED_IMAGES.culturalStage,
      dateBs: '2082/12/22',
      highlights: '',
    },
    {
      id: 'plate_toppers',
      albumName: 'SEE & BLE Toppers Board',
      plateType: 'toppers',
      title: 'Academic Excellence Board 2082',
      caption: 'Celebrating our top-performing graduates in SEE & Basic Level Examinations.',
      mediaUrl: '',
      dateBs: '2082/12/30',
      highlights: '1. Nisha Tamang — 3.92 GPA (SEE)\n2. Bibek Karki — 3.85 GPA (SEE)\n3. Aarav Rai — 3.88 GPA (BLE Class 8)\n4. Anisha Acharya — 3.80 GPA (BLE Class 8)',
    },
    {
      id: 'plate_donors',
      albumName: 'Donor & Well-Wisher Plate',
      plateType: 'donor',
      title: 'Library & Scholarship Donors',
      caption: 'With heartfelt gratitude to community contributors supporting underprivileged learners.',
      mediaUrl: '',
      dateBs: '2083/01/01',
      highlights: '• Shree Majhuwagadhi Education Trust — NPR 5,00,000\n• Late Bhakta Bahadur Rai Family — NPR 2,50,000\n• Alumni Association Kathmandu Chapter — 12 Computers',
    },
  ];

  for (const g of galleryItems) {
    const { id, ...rest } = g;
    await safeSeedDoc('galleryPlates', id, {
      ...rest,
      createdBy: uid,
      visibility: 'school',
    });
  }

  // 9. Question Bank (Module 6)
  const papers = [
    {
      id: 'qp_8_math_first',
      grade: 'Class 8',
      subject: 'गणित (Mathematics)',
      academicYearBs: '2083',
      term: 'First Term',
      title: 'First Terminal Examination — Compulsory Mathematics',
      fullMarks: 50,
      passMarks: 18,
      teacherName: 'Sita Sharma',
      contentText: `Shree Himalaya Secondary School\nFirst Terminal Examination - 2083\nClass: 8 | Subject: Compulsory Mathematics | FM: 50 | PM: 18\n\nGroup A (10 x 1 = 10)\n1. Define a null set with one example.\n2. Convert 1011₂ into decimal number system.\n3. Find the value of (a + b)² if a = 3, b = 4.\n\nGroup B (6 x 4 = 24)\n4. In a survey of 60 students, 35 like football, 30 like volleyball, and 10 like neither. Draw a Venn diagram and find how many like both.\n5. Simplify: (x² - 9) / (x - 3)\n\nGroup C (2 x 8 = 16)\n6. Prove that the sum of interior angles of a triangle is 180°.\n7. Calculate compound interest on NPR 20,000 at 10% p.a. for 2 years.`,
      attachmentName: '',
      attachmentDataUrl: '',
    },
    {
      id: 'qp_10_sci_final',
      grade: 'Class 10',
      subject: 'विज्ञान (Science)',
      academicYearBs: '2083',
      term: 'Final Term',
      title: 'Model Final Question Set — Science & Technology',
      fullMarks: 75,
      passMarks: 27,
      teacherName: 'Sita Sharma',
      contentText: `Shree Himalaya Secondary School\nFinal Model Examination - 2083\nClass: 10 | Subject: Science & Technology | FM: 75 | PM: 27\n\n1. State Newton's universal law of gravitation and write its mathematical formula.\n2. Differentiate between convex lens and concave lens (three points).\n3. Balance the chemical equation: Fe + H₂O → Fe₃O₄ + H₂.\n4. Explain Mendel's law of segregation with a monohybrid cross diagram.\n5. Discuss the causes and mitigation measures of climate change in Himalayan regions of Nepal.`,
      attachmentName: '',
      attachmentDataUrl: '',
    },
  ];

  for (const p of papers) {
    const { id, ...rest } = p;
    await safeSeedDoc('questions', id, {
      ...rest,
      createdBy: uid,
      visibility: 'school',
    });
  }

  // 10. Communication Hub seed messages (Module 4)
  await safeSeedDoc(
    'messages',
    'msg_tt_01',
    {
      channelType: 'teacher_teacher',
      roomId: 'staff_group',
      roomLabel: 'Staff Group Chat',
      senderUid: uid,
      senderName: userName,
      senderRole: 'head_teacher',
      text: 'नमस्ते सम्पूर्ण शिक्षकज्यूहरू! शैक्षिक वर्ष २०८३ को कक्षागत QR हाजिरी र पहिलो त्रैमासिक प्रश्नपत्र भण्डार अद्यावधिक गर्न अनुरोध छ।',
      isEdited: false,
    },
    false
  );

  await safeSeedDoc(
    'messages',
    'msg_smc_01',
    {
      channelType: 'teacher_smc',
      roomId: 'smc_general',
      roomLabel: 'SMC & Staff Decision Room',
      senderUid: uid,
      senderName: userName,
      senderRole: 'head_teacher',
      text: 'आगामी शुक्रबार दिउँसो १:०० बजे वि.व्य.स. बैठकमा SIP बजेट प्राथमिकता र स्मार्ट बोर्ड खरिद प्रस्तावमा छलफल हुनेछ।',
      isEdited: false,
    },
    false
  );

  await safeSeedDoc(
    'messages',
    'msg_tp_01',
    {
      channelType: 'teacher_parent',
      roomId: 'parent_aarav_rai',
      roomLabel: 'Kiran Rai (Parent of Aarav Rai, Class 8)',
      senderUid: uid,
      senderName: userName,
      senderRole: 'teacher',
      text: 'Namaste Kiranji, Aarav has maintained excellent QR attendance this Baisakh month. Please let us know if you need the first term syllabus.',
      isEdited: false,
    },
    false
  );
}
