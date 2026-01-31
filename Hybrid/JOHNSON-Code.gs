// =====================================================
// LPS ASSESSMENT PLATFORM - HYBRID BACKEND (JOHNSON)
// Combines: Math, ELA (with AI), ORF
// Optimized Token Usage: Batched Gemini Calls
//
// SETUP CHECKLIST:
// 1. Open Johnson's Google Sheet
// 2. Go to Extensions → Apps Script
// 3. Delete ALL existing code
// 4. Paste this ENTIRE file
// 5. Save (Cmd+S or Ctrl+S)
// 6. Run: setupAllSheets (grant permissions)
// 7. Deploy → New deployment → Web app:
//    - Execute as: Me
//    - Who has access: Anyone
// 8. Copy the web app URL (save for frontend)
// 9. Add trigger: hourlyProcessQueue, every 1 hour
//
// TABS CREATED:
// - Roster (MISTAR data - you provide this)
// - 5-PRE, 5-POST, 6-PRE, 6-POST (Math assessments)
// - ELA (Legacy student submissions)
// - ELA-Queue (AI processing queue)
// - ELA-Scores (AI + Teacher scores)
// - ORF (Oral Reading Fluency)
// =====================================================

// ========== CONFIGURATION ==========
const SCHOOL_CONFIG = {
  name: 'Johnson',
  key: 'johnson',
  // Johnson Gemini API Key
  geminiKey: 'AIzaSyB03MC3HHFE9oeyOCIBcC3mS0kmdjfWZrs'
};

// Processing configuration (Conservative for production)
const PROCESSING_CONFIG = {
  BATCH_SIZE: 3,              // Grade 3 essays per Gemini call
  MAX_PER_RUN: 10,            // Max 10 batches = 30 essays per trigger run
  MIN_DELAY_MS: 15000,        // 15 seconds between API calls
  THRESHOLD_TRIGGER: 10,      // Auto-process when 10 essays queued
  MAX_RETRIES: 2,             // Retry failed items this many times
  HOURLY_PROCESSING: true     // Process queue every hour
};

// For admin override (faster processing)
const ADMIN_CONFIG = {
  BATCH_SIZE: 5,              // Grade 5 essays per call
  MAX_PER_RUN: 20,            // Max 20 batches = 100 essays per run
  MIN_DELAY_MS: 5000,         // 5 seconds between calls
};

// ========== SPREADSHEET HELPERS ==========
function getSpreadsheet() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function getOrCreateSheet(name, headers) {
  const ss = getSpreadsheet();
  let sheet = ss.getSheetByName(name);

  if (!sheet) {
    sheet = ss.insertSheet(name);
    if (headers && headers.length > 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length)
        .setFontWeight('bold')
        .setBackground('#f0f0f0');
      sheet.setFrozenRows(1);
    }
    Logger.log(`✅ Created sheet: ${name}`);
  } else {
    Logger.log(`⏭️  Sheet already exists: ${name}`);
  }
  return sheet;
}

// ========== SETUP - Run this ONCE ==========
function setupAllSheets() {
  Logger.log('🚀 Starting setup for ' + SCHOOL_CONFIG.name);
  const ss = getSpreadsheet();

  // Math assessment sheets
  const mathSheets = ['5-PRE', '5-POST', '6-PRE', '6-POST'];
  const mathHeaders = [
    'StudentID', 'FirstName', 'LastName', 'Teacher',
    'Timestamp', 'TimeElapsed', 'FocusLost', 'Status', 'LastActive',
    'AutoScore', 'WorkScore', 'GritScore',
    'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A10',
    'A11', 'A12', 'A13', 'A14', 'A15', 'A16', 'A17', 'A18', 'A19', 'A20'
  ];

  mathSheets.forEach(name => getOrCreateSheet(name, mathHeaders));

  // ELA Queue (for AI processing)
  const queueHeaders = [
    'QueueID', 'School', 'CourseID', 'CourseName', 'AssignmentID', 'AssignmentName',
    'StudentID', 'SubmissionID', 'StudentName', 'Grade', 'DocID', 'EssayHash',
    'Status', 'Attempts', 'QueuedAt', 'ProcessedAt', 'Error'
  ];
  getOrCreateSheet('ELA-Queue', queueHeaders);

  // ELA Scores (AI + Teacher grades)
  const scoresHeaders = [
    'RecordID', 'School', 'CourseID', 'CourseName', 'AssignmentID', 'AssignmentName',
    'StudentID', 'SubmissionID', 'StudentName', 'Email', 'Grade', 'Teacher',
    'DocID', 'WordCount', 'EssayHash',
    'AI_Intro', 'AI_Org', 'AI_Reasons', 'AI_Trans', 'AI_Concl', 'AI_Overall', 'AI_Grammar', 'AI_Conv',
    'AI_Summary', 'AI_ProcessedAt',
    'T_Intro', 'T_Org', 'T_Reasons', 'T_Trans', 'T_Concl', 'T_Overall', 'T_Grammar', 'T_Conv',
    'TeacherOpenedAt', 'TeacherVerifiedAt', 'GradedBy', 'GradedAt', 'Notes'
  ];
  getOrCreateSheet('ELA-Scores', scoresHeaders);

  // Legacy ELA (for non-Classroom essays)
  const elaHeaders = [
    'StudentID', 'FirstName', 'LastName', 'Teacher', 'Grade',
    'Essay', 'WordCount', 'Status', 'SavedAt', 'SubmittedAt',
    'Focus', 'Organization', 'Evidence', 'Language', 'Conventions',
    'Total', 'GradedAt', 'GradedBy'
  ];
  getOrCreateSheet('ELA', elaHeaders);

  // ORF (Oral Reading Fluency)
  const orfHeaders = [
    'StudentID', 'StudentName', 'Teacher', 'Grade', 'Window', 'Form', 'Date',
    'P1_WCPM', 'P1_Accuracy', 'P1_Comprehension', 'P1_Prosody',
    'P2_WCPM', 'P2_Accuracy', 'P2_Comprehension', 'P2_Prosody',
    'Mean_WCPM', 'Mean_Accuracy', 'Percentile',
    'P1_Errors', 'P2_Errors', 'P1_LastWord', 'P2_LastWord'
  ];
  getOrCreateSheet('ORF', orfHeaders);

  // Check for Roster
  const roster = ss.getSheetByName('Roster');
  if (!roster) {
    Logger.log('⚠️  No Roster tab found. Please create one with MISTAR data.');
  } else {
    Logger.log('✅ Roster tab exists');
  }

  // Set up hourly trigger
  setupHourlyTrigger();

  Logger.log('');
  Logger.log('🎉 SETUP COMPLETE!');
  Logger.log('');
  Logger.log('NEXT STEPS:');
  Logger.log('1. Make sure Roster tab has MISTAR student data');
  Logger.log('2. Deploy → New deployment → Web app');
  Logger.log('3. Copy the web app URL for your frontend');
  Logger.log('4. Trigger is set: hourlyProcessQueue runs every hour');

  return { success: true, message: 'Setup complete for ' + SCHOOL_CONFIG.name };
}

function setupHourlyTrigger() {
  // Delete existing triggers for hourlyProcessQueue
  const triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(t => {
    if (t.getHandlerFunction() === 'hourlyProcessQueue') {
      ScriptApp.deleteTrigger(t);
    }
  });

  // Create new hourly trigger
  ScriptApp.newTrigger('hourlyProcessQueue')
    .timeBased()
    .everyHours(1)
    .create();

  Logger.log('✅ Hourly trigger set for AI queue processing');
}

// ========== MAIN ENTRY POINTS (Webhooks) ==========
function doGet(e) {
  const action = e.parameter.action;
  const callback = e.parameter.callback;
  let result;

  try {
    switch (action) {
      // Roster
      case 'getRoster': result = getRoster(); break;

      // Math
      case 'getSubmissions': result = getSubmissions(e.parameter.grade, e.parameter.version, e.parameter.teacher); break;
      case 'getStudentStatus': result = getStudentStatus(e.parameter.studentId, e.parameter.grade, e.parameter.version); break;
      case 'checkSubmission': result = checkSubmission(e.parameter.studentId, e.parameter.grade, e.parameter.version); break;

      // ELA AI (Google Classroom)
      case 'getQueueStatus': result = getQueueStatus(e.parameter.school); break;
      case 'getAllScores': result = getAllScores(e.parameter.courseId, e.parameter.assignmentId); break;

      // Legacy ELA
      case 'getELADraft': result = getELADraft(e.parameter.studentId); break;
      case 'getELASubmissions': result = getELASubmissions(e.parameter.teacher); break;

      // ORF
      case 'getORFData': result = getORFData(e.parameter.teacher, e.parameter.window); break;

      default: result = { error: 'Unknown action: ' + action };
    }
  } catch (err) {
    result = { error: err.toString(), stack: err.stack };
  }

  // Support JSONP callback
  if (callback) {
    return ContentService.createTextOutput(callback + '(' + JSON.stringify(result) + ')')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }

  return ContentService.createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  let result;

  try {
    const data = JSON.parse(e.postData.contents);
    const action = data.action;

    switch (action) {
      // Math
      case 'submitAssessment': result = submitAssessment(data); break;
      case 'saveDraft': result = saveDraft(data); break;
      case 'startAssessment': result = startAssessment(data); break;
      case 'allowRetest': result = allowRetest(data.studentId, data.grade, data.version); break;
      case 'saveTeacherGrades': result = saveTeacherGrades(data); break;

      // ELA AI Queue
      case 'enqueueForAI': result = enqueueForAI(data); break;
      case 'enqueueAllForAI': result = enqueueAllForAI(data); break;
      case 'forceProcessQueue': result = forceProcessQueue(data.school, data.useAdminConfig); break;
      case 'saveTeacherScores': result = saveTeacherScores(data); break;
      case 'markAsOpened': result = markAsOpened(data); break;
      case 'markAsVerified': result = markAsVerified(data); break;
      case 'clearQueue': result = clearQueue(data.school); break;

      // Legacy ELA
      case 'saveELADraft': result = saveELADraft(data); break;
      case 'submitELA': result = submitELA(data); break;
      case 'saveELAScores': result = saveELAScores(data); break;

      // ORF
      case 'saveORFAssessment': result = saveORFAssessment(data); break;

      default: result = { error: 'Unknown action: ' + action };
    }
  } catch (err) {
    result = { error: err.toString(), stack: err.stack };
  }

  return ContentService.createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}

// ========== ROSTER ==========
function getRoster() {
  const ss = getSpreadsheet();
  const sheet = ss.getSheetByName('Roster');
  if (!sheet) return { error: 'No "Roster" tab found.' };

  const data = sheet.getDataRange().getValues();
  let headerRow = -1;

  // Find header row
  for (let i = 0; i < Math.min(10, data.length); i++) {
    const row = data[i].map(c => c.toString().toLowerCase());
    if (row.includes('advisor') || row.includes('student') || row.includes('teacher')) {
      headerRow = i;
      break;
    }
  }

  if (headerRow === -1) return { error: 'Could not find header row in Roster.' };

  const headers = data[headerRow].map(h => h.toString().toLowerCase().trim());
  const cols = {
    advisor: headers.findIndex(h => h === 'advisor' || h === 'teacher'),
    student: headers.indexOf('student'),
    grade: headers.indexOf('grade'),
    lastname: headers.indexOf('lastname'),
    firstname: headers.indexOf('firstname'),
    email: headers.indexOf('email')
  };

  const students = [];

  for (let i = headerRow + 1; i < data.length; i++) {
    const row = data[i];
    let firstName = '', lastName = '', studentId = '';

    // Parse student field (format: "LastName, FirstName [MISTAR_ID]")
    if (cols.student >= 0 && row[cols.student]) {
      const studentCell = row[cols.student].toString();
      const bracketMatch = studentCell.match(/\[(\d+)\]/);
      if (bracketMatch) studentId = bracketMatch[1];

      const nameOnly = studentCell.replace(/\s*\[\d+\]/, '').trim();
      const parts = nameOnly.split(',');
      lastName = (parts[0] || '').trim();
      firstName = (parts[1] || '').trim();
    }

    // Override with explicit columns if they exist
    if (cols.firstname >= 0 && row[cols.firstname]) firstName = row[cols.firstname].toString().trim();
    if (cols.lastname >= 0 && row[cols.lastname]) lastName = row[cols.lastname].toString().trim();

    if (!firstName && !lastName) continue;

    // If no MISTAR ID found, generate from name
    if (!studentId) {
      const grade = cols.grade >= 0 ? row[cols.grade]?.toString().trim() || '' : '';
      studentId = `${lastName}_${firstName}_${grade}`.replace(/\s+/g, '_');
    }

    const teacher = cols.advisor >= 0 ? row[cols.advisor]?.toString().trim() || '' : '';
    const grade = cols.grade >= 0 ? row[cols.grade]?.toString().trim() || '' : '';
    const email = cols.email >= 0 ? row[cols.email]?.toString().trim().toLowerCase() || '' : '';

    students.push({ studentId, firstName, lastName, teacher, grade, email });
  }

  return { students };
}

// Match Google Classroom student to MISTAR roster
function matchStudentToRoster(classroomEmail, classroomName, roster) {
  if (!roster || !roster.students || roster.students.length === 0) return null;

  const students = roster.students;
  const emailLower = (classroomEmail || '').toLowerCase().trim();
  const nameLower = (classroomName || '').toLowerCase().trim();

  // Strategy 1: Exact email match
  if (emailLower) {
    const emailMatch = students.find(s => s.email && s.email.toLowerCase() === emailLower);
    if (emailMatch) return emailMatch;
  }

  // Strategy 2: Email prefix match
  if (emailLower) {
    const emailPrefix = emailLower.split('@')[0];
    const prefixMatch = students.find(s => {
      if (!s.email) return false;
      const rosterPrefix = s.email.toLowerCase().split('@')[0];
      return rosterPrefix === emailPrefix;
    });
    if (prefixMatch) return prefixMatch;
  }

  // Strategy 3: Exact name match
  if (nameLower) {
    const nameMatch = students.find(s => {
      const fullName = `${s.firstName} ${s.lastName}`.toLowerCase();
      const reverseName = `${s.lastName}, ${s.firstName}`.toLowerCase();
      return fullName === nameLower || reverseName === nameLower;
    });
    if (nameMatch) return nameMatch;
  }

  // Strategy 4: Fuzzy name match
  if (nameLower) {
    const nameParts = nameLower.split(/[\s,]+/).filter(p => p.length > 1);
    const fuzzyMatch = students.find(s => {
      const firstLower = s.firstName.toLowerCase();
      const lastLower = s.lastName.toLowerCase();
      return nameParts.includes(firstLower) && nameParts.includes(lastLower);
    });
    if (fuzzyMatch) return fuzzyMatch;
  }

  return null;
}

// ========== MATH FUNCTIONS ==========
function getSheetName(grade, version) {
  return `${grade}-${version.toUpperCase()}`;
}

function submitAssessment(data) {
  const sheetName = getSheetName(data.grade, data.version);
  const ss = getSpreadsheet();
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) return { error: 'Sheet not found: ' + sheetName };

  const allData = sheet.getDataRange().getValues();
  let rowIndex = -1;

  for (let i = 1; i < allData.length; i++) {
    if (allData[i][0] == data.studentId) {
      rowIndex = i + 1;
      break;
    }
  }

  const answers = data.answers || [];
  const rowData = [
    data.studentId, data.firstName, data.lastName, data.teacher,
    new Date().toISOString(), data.timeElapsed || 0, data.focusLost || 0,
    'submitted', new Date().toISOString(), data.autoScore || 0, '', '',
    ...answers.slice(0, 20)
  ];

  while (rowData.length < 32) rowData.push('');

  if (rowIndex > 0) {
    sheet.getRange(rowIndex, 1, 1, rowData.length).setValues([rowData]);
  } else {
    sheet.appendRow(rowData);
  }

  return { success: true };
}

function saveDraft(data) {
  const sheetName = getSheetName(data.grade, data.version);
  const ss = getSpreadsheet();
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) return { error: 'Sheet not found' };

  const allData = sheet.getDataRange().getValues();
  let rowIndex = -1;

  for (let i = 1; i < allData.length; i++) {
    if (allData[i][0] == data.studentId && allData[i][7] !== 'submitted') {
      rowIndex = i + 1;
      break;
    }
  }

  const answers = data.answers || [];
  const rowData = [
    data.studentId, data.firstName, data.lastName, data.teacher,
    '', data.timeElapsed || 0, data.focusLost || 0,
    'draft', new Date().toISOString(), '', '', '',
    ...answers.slice(0, 20)
  ];

  while (rowData.length < 32) rowData.push('');

  if (rowIndex > 0) {
    sheet.getRange(rowIndex, 1, 1, rowData.length).setValues([rowData]);
  } else {
    sheet.appendRow(rowData);
  }

  return { success: true };
}

function startAssessment(data) {
  const sheetName = getSheetName(data.grade, data.version);
  const ss = getSpreadsheet();
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) return { error: 'Sheet not found' };

  const allData = sheet.getDataRange().getValues();
  for (let i = 1; i < allData.length; i++) {
    if (allData[i][0] == data.studentId) {
      if (allData[i][7] === 'submitted') {
        return { success: true, alreadySubmitted: true };
      }
      return { success: true };
    }
  }

  const rowData = [
    data.studentId, data.firstName, data.lastName, data.teacher,
    '', 0, 0, 'started', new Date().toISOString()
  ];
  sheet.appendRow(rowData);
  return { success: true };
}

function checkSubmission(studentId, grade, version) {
  const sheetName = getSheetName(grade, version);
  const ss = getSpreadsheet();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return { submitted: false };

  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] == studentId) {
      return {
        submitted: data[i][7] === 'submitted',
        status: data[i][7] || 'none',
        answers: data[i].slice(12, 32)
      };
    }
  }
  return { submitted: false, status: 'none' };
}

function getStudentStatus(studentId, grade, version) {
  return checkSubmission(studentId, grade, version);
}

function getSubmissions(grade, version, teacher) {
  const sheetName = getSheetName(grade, version);
  const ss = getSpreadsheet();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return { submissions: [] };

  const data = sheet.getDataRange().getValues();
  const submissions = [];

  for (let i = 1; i < data.length; i++) {
    if (teacher && data[i][3] !== teacher) continue;
    submissions.push({
      studentId: data[i][0],
      firstName: data[i][1],
      lastName: data[i][2],
      teacher: data[i][3],
      timestamp: data[i][4],
      timeElapsed: data[i][5],
      focusLost: data[i][6],
      status: data[i][7],
      lastActive: data[i][8],
      autoScore: data[i][9],
      workScore: data[i][10],
      gritScore: data[i][11],
      answers: data[i].slice(12, 32)
    });
  }
  return { submissions };
}

function allowRetest(studentId, grade, version) {
  const sheetName = getSheetName(grade, version);
  const ss = getSpreadsheet();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return { error: 'Sheet not found' };

  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] == studentId) {
      sheet.getRange(i + 1, 8).setValue('retest_allowed');
      return { success: true };
    }
  }
  return { error: 'Student not found' };
}

function saveTeacherGrades(data) {
  const sheetName = getSheetName(data.grade, data.version);
  const ss = getSpreadsheet();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return { error: 'Sheet not found' };

  const allData = sheet.getDataRange().getValues();
  for (let i = 1; i < allData.length; i++) {
    if (allData[i][0] == data.studentId) {
      sheet.getRange(i + 1, 10).setValue(data.autoScore || 0);
      sheet.getRange(i + 1, 11).setValue(data.workScore || 0);
      sheet.getRange(i + 1, 12).setValue(data.gritScore || 0);
      return { success: true };
    }
  }
  return { error: 'Student not found' };
}

// ========== ELA AI QUEUE MANAGEMENT ==========

// Hash function for essay deduplication
function computeHash(text) {
  const normalized = (text || '').replace(/\s+/g, ' ').trim().toLowerCase();
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, normalized)
    .map(b => ('0' + (b & 0xFF).toString(16)).slice(-2))
    .join('')
    .substring(0, 16);
}

// Enqueue single essay for AI processing
function enqueueForAI(data) {
  const sheet = getOrCreateSheet('ELA-Queue', []);
  const existing = findQueueRow(data.courseId, data.assignmentId, data.studentId);

  // If already queued and not error, skip
  if (existing.found && existing.status !== 'error') {
    return {
      success: true,
      message: 'Already in queue',
      queueId: existing.queueId,
      status: existing.status
    };
  }

  const queueId = 'Q' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
  const hash = computeHash(data.essayText || '');

  const rowData = [
    queueId,
    SCHOOL_CONFIG.key,
    data.courseId || '',
    data.courseName || '',
    data.assignmentId || '',
    data.assignmentName || '',
    data.studentId || '',
    data.submissionId || '',
    data.studentName || '',
    data.grade || '5',
    data.docId || '',
    hash,
    'pending',
    0,
    new Date().toISOString(),
    '',
    ''
  ];

  if (existing.found && existing.status === 'error') {
    // Replace error row
    sheet.getRange(existing.rowIndex, 1, 1, rowData.length).setValues([rowData]);
  } else {
    // Add new row
    sheet.appendRow(rowData);
  }

  // Check threshold trigger
  checkThresholdTrigger();

  return { success: true, queueId, status: 'pending' };
}

// Enqueue multiple essays at once
function enqueueAllForAI(data) {
  const submissions = data.submissions || [];
  let queued = 0;
  let skipped = 0;

  for (const sub of submissions) {
    const result = enqueueForAI({
      school: data.school,
      courseId: data.courseId,
      courseName: data.courseName,
      assignmentId: data.assignmentId,
      assignmentName: data.assignmentName,
      studentId: sub.studentId,
      submissionId: sub.submissionId,
      studentName: sub.name,
      grade: data.grade || '5',
      docId: sub.docId,
      essayText: sub.essayText || ''
    });

    if (result.success) {
      if (result.message && result.message.includes('Already')) {
        skipped++;
      } else {
        queued++;
      }
    }
  }

  return { success: true, queued, skipped, total: submissions.length };
}

// Find queue row for a specific submission
function findQueueRow(courseId, assignmentId, studentId) {
  const sheet = getOrCreateSheet('ELA-Queue', []);
  const data = sheet.getDataRange().getValues();

  for (let i = 1; i < data.length; i++) {
    if (data[i][2] === courseId &&
        data[i][4] === assignmentId &&
        data[i][6] === studentId) {
      return {
        found: true,
        rowIndex: i + 1,
        queueId: data[i][0],
        status: data[i][12]
      };
    }
  }
  return { found: false };
}

// Check if threshold met and trigger processing
function checkThresholdTrigger() {
  const sheet = getOrCreateSheet('ELA-Queue', []);
  const data = sheet.getDataRange().getValues();
  let pending = 0;

  for (let i = 1; i < data.length; i++) {
    if (data[i][12] === 'pending') pending++;
  }

  if (pending >= PROCESSING_CONFIG.THRESHOLD_TRIGGER) {
    Logger.log(`Threshold met (${pending} pending). Auto-processing queue...`);
    processAIQueue(false); // false = use production config
  }
}

// Force process queue (for admin/testing)
function forceProcessQueue(school, useAdminConfig) {
  Logger.log('Force processing queue. Admin mode: ' + (useAdminConfig ? 'YES' : 'NO'));
  return processAIQueue(useAdminConfig || false);
}

// Hourly trigger function
function hourlyProcessQueue() {
  Logger.log('Hourly queue processing triggered');
  return processAIQueue(false);
}

// Main AI queue processor
function processAIQueue(useAdminConfig) {
  const config = useAdminConfig ? ADMIN_CONFIG : PROCESSING_CONFIG;

  Logger.log(`Processing queue with ${useAdminConfig ? 'ADMIN' : 'PRODUCTION'} config`);
  Logger.log(`Batch size: ${config.BATCH_SIZE}, Max batches: ${config.MAX_PER_RUN}, Delay: ${config.MIN_DELAY_MS}ms`);

  const queueSheet = getOrCreateSheet('ELA-Queue', []);
  const scoresSheet = getOrCreateSheet('ELA-Scores', []);
  const queueData = queueSheet.getDataRange().getValues();

  // Find pending items
  const pending = [];
  for (let i = 1; i < queueData.length; i++) {
    const status = queueData[i][12];
    const attempts = queueData[i][13] || 0;

    if (status === 'pending' && attempts < PROCESSING_CONFIG.MAX_RETRIES) {
      pending.push({ rowIndex: i + 1, data: queueData[i] });
    }
  }

  if (pending.length === 0) {
    Logger.log('No pending items in queue');
    return { processed: 0, pending: 0 };
  }

  Logger.log(`Found ${pending.length} pending items`);

  let processed = 0;
  const maxBatches = Math.min(config.MAX_PER_RUN, Math.ceil(pending.length / config.BATCH_SIZE));

  for (let b = 0; b < maxBatches; b++) {
    const startIdx = b * config.BATCH_SIZE;
    const batch = pending.slice(startIdx, startIdx + config.BATCH_SIZE);

    if (batch.length === 0) break;

    Logger.log(`Processing batch ${b + 1}/${maxBatches} (${batch.length} essays)`);

    // Mark as processing
    batch.forEach(item => {
      queueSheet.getRange(item.rowIndex, 13).setValue('processing');
      queueSheet.getRange(item.rowIndex, 14).setValue((item.data[13] || 0) + 1);
    });

    // Process batch with Gemini
    const result = processBatchWithGemini(batch);

    if (result.error) {
      Logger.log('Batch error: ' + result.error);
      batch.forEach(item => {
        queueSheet.getRange(item.rowIndex, 13).setValue('error');
        queueSheet.getRange(item.rowIndex, 17).setValue(result.error);
      });
    } else {
      // Save successful results
      for (const item of batch) {
        const scores = result.scores[item.data[6]]; // By studentId

        if (scores) {
          // Save to ELA-Scores
          const recordId = 'R' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
          const scoresRow = [
            recordId,
            item.data[1], // school
            item.data[2], // courseId
            item.data[3], // courseName
            item.data[4], // assignmentId
            item.data[5], // assignmentName
            item.data[6], // studentId
            item.data[7], // submissionId
            item.data[8], // studentName
            '', // email
            item.data[9], // grade
            '', // teacher
            item.data[10], // docId
            scores.wordCount || 0,
            item.data[11], // hash
            // AI scores
            scores.intro,
            scores.organization,
            scores.reasons,
            scores.transitions,
            scores.conclusion,
            scores.overall,
            scores.grammar,
            scores.conventions,
            scores.summary || '',
            new Date().toISOString(),
            // Teacher scores (empty initially)
            '', '', '', '', '', '', '', '',
            // Tracking fields
            '', '', '', '', ''
          ];

          scoresSheet.appendRow(scoresRow);

          // Mark queue item as complete
          queueSheet.getRange(item.rowIndex, 13).setValue('complete');
          queueSheet.getRange(item.rowIndex, 16).setValue(new Date().toISOString());
          processed++;
        } else {
          queueSheet.getRange(item.rowIndex, 13).setValue('error');
          queueSheet.getRange(item.rowIndex, 17).setValue('No scores returned from AI');
        }
      }
    }

    // Delay between batches (except after last batch)
    if (b < maxBatches - 1) {
      Logger.log(`Waiting ${config.MIN_DELAY_MS}ms before next batch...`);
      Utilities.sleep(config.MIN_DELAY_MS);
    }
  }

  Logger.log(`Processed ${processed} essays successfully`);
  return { processed, pending: pending.length - processed };
}

// Process a batch of essays with Gemini (BATCHED API CALL)
function processBatchWithGemini(batch) {
  // Build prompt with multiple essays
  let essaysText = '';

  for (const item of batch) {
    const docId = item.data[10];
    let essayText = '';

    if (docId) {
      try {
        const doc = DocumentApp.openById(docId);
        essayText = doc.getBody().getText();
      } catch (e) {
        Logger.log(`Could not access doc ${docId}: ${e}`);
        essayText = '[Could not access document]';
      }
    }

    // Truncate to 3000 chars per essay
    essaysText += `\n===STUDENT_ID:${item.data[6]}===\n${essayText.substring(0, 3000)}\n`;
  }

  const prompt = `You are grading ${batch.length} 5th/6th grade opinion essays using this scale:
1 = Not Yet (NY), 2 = Approaching (AS), 3 = On Target (OT), 4 = Meeting Standard (MS)

CRITERIA (W.5.1/W.6.1):
- intro: Introduces topic & states opinion clearly
- organization: Uses clear organizational structure
- reasons: Supports opinion with reasons, facts, and details
- transitions: Uses linking words/phrases to connect ideas
- conclusion: Provides concluding statement/section
- overall: Overall mastery of W.5.1 or W.6.1 standard
- grammar: Grammar and usage (L.5.1 or L.6.1)
- conventions: Capitalization, punctuation, spelling (L.5.2 or L.6.2)

ESSAYS:
${essaysText}

Respond with JSON array ONLY (no markdown, no explanation):
[{"studentId":"ID","intro":N,"organization":N,"reasons":N,"transitions":N,"conclusion":N,"overall":N,"grammar":N,"conventions":N,"summary":"Brief 1-2 sentence feedback","wordCount":N}]`;

  const url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=' + SCHOOL_CONFIG.geminiKey;

  const payload = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.3,
      maxOutputTokens: 4096
    }
  };

  try {
    const response = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });

    const responseCode = response.getResponseCode();

    if (responseCode === 429) {
      Logger.log('Rate limited (429). Waiting 30s and retrying...');
      Utilities.sleep(30000);

      // Retry once
      const retryResponse = UrlFetchApp.fetch(url, {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify(payload),
        muteHttpExceptions: true
      });

      if (retryResponse.getResponseCode() === 429) {
        return { error: 'Rate limited even after retry. Wait 1 hour and try again.' };
      }

      if (retryResponse.getResponseCode() !== 200) {
        return { error: 'API error after retry: ' + retryResponse.getResponseCode() };
      }

      // Parse retry response
      const retryData = JSON.parse(retryResponse.getContentText());
      return parseGeminiResponse(retryData);
    }

    if (responseCode !== 200) {
      return { error: `API error: ${responseCode} - ${response.getContentText().substring(0, 200)}` };
    }

    const data = JSON.parse(response.getContentText());
    return parseGeminiResponse(data);

  } catch (e) {
    return { error: e.toString() };
  }
}

// Parse Gemini response and extract scores
function parseGeminiResponse(data) {
  const aiText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';

  if (!aiText) {
    return { error: 'No text in AI response' };
  }

  // Remove markdown code blocks if present
  const cleanText = aiText.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();

  // Try to find JSON array or object
  let results;
  const arrayMatch = cleanText.match(/\[[\s\S]*\]/);
  const objectMatch = cleanText.match(/\{[\s\S]*\}/);

  if (arrayMatch) {
    results = JSON.parse(arrayMatch[0]);
  } else if (objectMatch) {
    results = [JSON.parse(objectMatch[0])]; // Wrap single object in array
  } else {
    return { error: 'Could not parse AI response: ' + cleanText.substring(0, 100) };
  }

  // Ensure results is an array
  if (!Array.isArray(results)) {
    results = [results];
  }

  // Validate and normalize scores
  const scores = {};

  for (const r of results) {
    scores[r.studentId] = {
      intro: Math.min(4, Math.max(1, parseInt(r.intro) || 2)),
      organization: Math.min(4, Math.max(1, parseInt(r.organization) || 2)),
      reasons: Math.min(4, Math.max(1, parseInt(r.reasons) || 2)),
      transitions: Math.min(4, Math.max(1, parseInt(r.transitions) || 2)),
      conclusion: Math.min(4, Math.max(1, parseInt(r.conclusion) || 2)),
      overall: Math.min(4, Math.max(1, parseInt(r.overall) || 2)),
      grammar: Math.min(4, Math.max(1, parseInt(r.grammar) || 2)),
      conventions: Math.min(4, Math.max(1, parseInt(r.conventions) || 2)),
      summary: r.summary || '',
      wordCount: r.wordCount || 0
    };
  }

  return { scores };
}

// Get queue status
function getQueueStatus(school) {
  const sheet = getOrCreateSheet('ELA-Queue', []);
  const data = sheet.getDataRange().getValues();
  const status = { pending: 0, processing: 0, complete: 0, error: 0 };

  for (let i = 1; i < data.length; i++) {
    const s = data[i][12] || 'pending';
    status[s] = (status[s] || 0) + 1;
  }

  return status;
}

// Get all scores for an assignment
function getAllScores(courseId, assignmentId) {
  const sheet = getOrCreateSheet('ELA-Scores', []);
  const data = sheet.getDataRange().getValues();
  const scores = {};

  for (let i = 1; i < data.length; i++) {
    if (data[i][2] === courseId && data[i][4] === assignmentId) {
      const studentId = data[i][6];
      scores[studentId] = {
        aiScores: data[i][15] ? {
          intro: data[i][15],
          organization: data[i][16],
          reasons: data[i][17],
          transitions: data[i][18],
          conclusion: data[i][19],
          overall: data[i][20],
          grammar: data[i][21],
          conventions: data[i][22]
        } : null,
        aiSummary: data[i][23] || '',
        aiProcessedAt: data[i][24] || null,
        teacherScores: data[i][25] ? {
          intro: data[i][25],
          organization: data[i][26],
          reasons: data[i][27],
          transitions: data[i][28],
          conclusion: data[i][29],
          overall: data[i][30],
          grammar: data[i][31],
          conventions: data[i][32]
        } : null,
        openedAt: data[i][33] || null,
        verifiedAt: data[i][34] || null,
        gradedBy: data[i][35] || null
      };
    }
  }

  return { scores };
}

// Save teacher scores
function saveTeacherScores(data) {
  const sheet = getOrCreateSheet('ELA-Scores', []);
  const allData = sheet.getDataRange().getValues();

  for (let i = 1; i < allData.length; i++) {
    if (allData[i][2] === data.courseId &&
        allData[i][4] === data.assignmentId &&
        allData[i][6] === data.studentId) {

      const scores = data.scores || {};
      sheet.getRange(i + 1, 26, 1, 8).setValues([[
        scores.intro || '',
        scores.organization || '',
        scores.reasons || '',
        scores.transitions || '',
        scores.conclusion || '',
        scores.overall || '',
        scores.grammar || '',
        scores.conventions || ''
      ]]);

      sheet.getRange(i + 1, 36).setValue(data.gradedBy || '');
      sheet.getRange(i + 1, 37).setValue(new Date().toISOString());

      return { success: true };
    }
  }

  return { error: 'Score record not found' };
}

// Mark essay as opened by teacher
function markAsOpened(data) {
  const sheet = getOrCreateSheet('ELA-Scores', []);
  const allData = sheet.getDataRange().getValues();

  for (let i = 1; i < allData.length; i++) {
    if (allData[i][2] === data.courseId &&
        allData[i][4] === data.assignmentId &&
        allData[i][6] === data.studentId) {

      if (!allData[i][33]) {
        sheet.getRange(i + 1, 34).setValue(new Date().toISOString());
      }
      return { success: true };
    }
  }
  return { success: false };
}

// Mark essay as verified by teacher
function markAsVerified(data) {
  const sheet = getOrCreateSheet('ELA-Scores', []);
  const allData = sheet.getDataRange().getValues();

  for (let i = 1; i < allData.length; i++) {
    if (allData[i][2] === data.courseId &&
        allData[i][4] === data.assignmentId &&
        allData[i][6] === data.studentId) {

      sheet.getRange(i + 1, 35).setValue(new Date().toISOString());
      return { success: true };
    }
  }
  return { success: false };
}

// Clear queue (admin function)
function clearQueue(school) {
  const sheet = getOrCreateSheet('ELA-Queue', []);
  const data = sheet.getDataRange().getValues();

  for (let i = data.length - 1; i >= 1; i--) {
    if (!school || data[i][1] === school) {
      sheet.deleteRow(i + 1);
    }
  }

  return { success: true, message: 'Queue cleared' };
}

// ========== LEGACY ELA (non-Classroom) ==========
function getELADraft(studentId) {
  const sheet = getOrCreateSheet('ELA', []);
  const data = sheet.getDataRange().getValues();

  for (let i = 1; i < data.length; i++) {
    if (data[i][0] == studentId && data[i][7] !== 'submitted') {
      return { essay: data[i][5] || '', wordCount: data[i][6] || 0 };
    }
  }
  return { essay: '', wordCount: 0 };
}

function saveELADraft(data) {
  const sheet = getOrCreateSheet('ELA', []);
  const allData = sheet.getDataRange().getValues();
  let rowIndex = -1;

  for (let i = 1; i < allData.length; i++) {
    if (allData[i][0] == data.studentId && allData[i][7] !== 'submitted') {
      rowIndex = i + 1;
      break;
    }
  }

  const rowData = [
    data.studentId,
    data.firstName,
    data.lastName,
    data.teacher,
    data.grade,
    data.essay,
    data.wordCount || 0,
    'draft',
    new Date().toISOString(),
    ''
  ];

  if (rowIndex > 0) {
    sheet.getRange(rowIndex, 1, 1, rowData.length).setValues([rowData]);
  } else {
    sheet.appendRow(rowData);
  }

  return { success: true };
}

function submitELA(data) {
  const sheet = getOrCreateSheet('ELA', []);
  const allData = sheet.getDataRange().getValues();
  let rowIndex = -1;

  for (let i = 1; i < allData.length; i++) {
    if (allData[i][0] == data.studentId) {
      rowIndex = i + 1;
      break;
    }
  }

  const rowData = [
    data.studentId,
    data.firstName,
    data.lastName,
    data.teacher,
    data.grade,
    data.essay,
    data.wordCount || 0,
    'submitted',
    '',
    new Date().toISOString()
  ];

  if (rowIndex > 0) {
    sheet.getRange(rowIndex, 1, 1, rowData.length).setValues([rowData]);
  } else {
    sheet.appendRow(rowData);
  }

  return { success: true };
}

function saveELAScores(data) {
  const sheet = getOrCreateSheet('ELA', []);
  const allData = sheet.getDataRange().getValues();

  for (let i = 1; i < allData.length; i++) {
    if (allData[i][0] == data.studentId) {
      const scores = data.scores || {};
      sheet.getRange(i + 1, 11, 1, 6).setValues([[
        scores.focus || '',
        scores.organization || '',
        scores.evidence || '',
        scores.language || '',
        scores.conventions || '',
        scores.total || ''
      ]]);
      sheet.getRange(i + 1, 17).setValue(new Date().toISOString());
      sheet.getRange(i + 1, 18).setValue(data.teacher || '');
      return { success: true };
    }
  }

  return { error: 'Student not found' };
}

function getELASubmissions(teacher) {
  const sheet = getOrCreateSheet('ELA', []);
  const data = sheet.getDataRange().getValues();
  const submissions = [];

  for (let i = 1; i < data.length; i++) {
    if (teacher && data[i][3] !== teacher) continue;
    submissions.push({
      studentId: data[i][0],
      firstName: data[i][1],
      lastName: data[i][2],
      teacher: data[i][3],
      grade: data[i][4],
      essay: data[i][5],
      wordCount: data[i][6],
      status: data[i][7],
      scores: {
        focus: data[i][10],
        organization: data[i][11],
        evidence: data[i][12],
        language: data[i][13],
        conventions: data[i][14],
        total: data[i][15]
      }
    });
  }

  return { submissions };
}

// ========== ORF (Oral Reading Fluency) ==========
function saveORFAssessment(data) {
  const sheet = getOrCreateSheet('ORF', []);
  const allData = sheet.getDataRange().getValues();
  let rowIndex = -1;
  const d = data.data || data;

  for (let i = 1; i < allData.length; i++) {
    if (allData[i][0] == d.studentId &&
        allData[i][4] === d.window &&
        allData[i][5] === d.form) {
      rowIndex = i + 1;
      break;
    }
  }

  const rowData = [
    d.studentId || '',
    d.student || '',
    d.teacher || '',
    d.grade || '',
    d.window || '',
    d.form || '',
    d.date || new Date().toISOString().split('T')[0],
    d.p1_wcpm || 0,
    d.p1_acc || 0,
    d.p1_comp || 0,
    d.p1_pros || 0,
    d.p2_wcpm || 0,
    d.p2_acc || 0,
    d.p2_comp || 0,
    d.p2_pros || 0,
    d.mean_wcpm || 0,
    d.mean_acc || 0,
    d.percentile || '',
    JSON.stringify(d.p1_marks || d.p1_errors || {}),
    JSON.stringify(d.p2_marks || d.p2_errors || {}),
    d.p1_last || d.p1_lastWord || 0,
    d.p2_last || d.p2_lastWord || 0
  ];

  if (rowIndex > 0) {
    sheet.getRange(rowIndex, 1, 1, rowData.length).setValues([rowData]);
  } else {
    sheet.appendRow(rowData);
  }

  return { success: true };
}

function getORFData(teacher, window) {
  const sheet = getOrCreateSheet('ORF', []);
  const data = sheet.getDataRange().getValues();
  const assessments = [];

  for (let i = 1; i < data.length; i++) {
    if ((teacher && data[i][2] !== teacher) || (window && data[i][4] !== window)) {
      continue;
    }

    assessments.push({
      studentId: data[i][0],
      student: data[i][1],
      teacher: data[i][2],
      grade: data[i][3],
      window: data[i][4],
      form: data[i][5],
      date: data[i][6],
      p1_wcpm: data[i][7],
      p1_acc: data[i][8],
      p1_comp: data[i][9],
      p1_pros: data[i][10],
      p2_wcpm: data[i][11],
      p2_acc: data[i][12],
      p2_comp: data[i][13],
      p2_pros: data[i][14],
      mean_wcpm: data[i][15],
      mean_acc: data[i][16],
      percentile: data[i][17]
    });
  }

  return { assessments };
}

// ========== MANUAL TRIGGERS (for testing) ==========
function manualProcessQueue() {
  return processAIQueue(false);
}

function manualProcessQueueAdmin() {
  return processAIQueue(true);
}

function manualSetupSheets() {
  return setupAllSheets();
}

function manualClearQueue() {
  return clearQueue(SCHOOL_CONFIG.key);
}
