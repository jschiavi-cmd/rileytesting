# ✅ Hybrid Solution - Verification Checklist

## Quick Verification

Run this checklist to ensure everything is properly deployed:

### Backend (Code.gs Files)

- [ ] `RILEY-Code.gs` exists (should be ~41KB)
- [ ] `COOPER-Code.gs` exists (should be ~41KB)  
- [ ] `JOHNSON-Code.gs` exists (should be ~41KB)
- [ ] Each Code.gs has correct school name in SCHOOL_CONFIG (lines 29-33)
- [ ] Each Code.gs has correct Gemini API key for that school

### Documentation

- [ ] `README.md` exists (overview and quick start)
- [ ] `📦 DEPLOYMENT GUIDE.md` exists (5-step deployment)

### Frontend - Portal Files

- [ ] `index.html` (main portal with 3 school cards)
- [ ] `riley/index.html` (Riley school portal)
- [ ] `cooper/index.html` (Cooper school portal)
- [ ] `johnson/index.html` (Johnson school portal)

### Frontend - Math (per school)

- [ ] `[school]/math/index.html` (student landing page)
- [ ] `[school]/math/5th/pre/index.html` (5th grade pre-test)
- [ ] `[school]/math/5th/post/index.html` (5th grade post-test)
- [ ] `[school]/math/6th/pre/index.html` (6th grade pre-test)
- [ ] `[school]/math/6th/post/index.html` (6th grade post-test)
- [ ] `[school]/math/teacher/index.html` (teacher grading portal)

### Frontend - ELA (per school)

- [ ] `[school]/ela-grading/index.html` (AI-powered grading with queue)

### Frontend - ORF (per school)

- [ ] `[school]/orf/index.html` (oral reading fluency tool)

### Assets

- [ ] `assets/riley-logo.png`
- [ ] `assets/cooper-logo.png`
- [ ] `assets/johnson-logo.png`

---

## File Count Verification

**Expected:**
- 3 Code.gs files
- 2 documentation files
- 1 main index.html
- 3 school index.html files
- 18 math HTML files (6 per school)
- 3 ELA grading HTML files (1 per school)
- 3 ORF HTML files (1 per school)
- 3 logo PNG files
- **Total: 36 files**

**Actual:** _____ files (run: `find Hybrid -type f | wc -l`)

---

## Feature Verification

### Math Assessment
```
1. Open [school]/math/
2. Select teacher and student
3. Start assessment
4. Answer questions
5. Submit
→ Should save to Math sheet
```

### ELA AI Grading
```
1. Open [school]/ela-grading/
2. Sign in with Google
3. Select assignment
4. Queue essays
→ Should add to ELA-Queue sheet
→ Should process within 1-60 minutes
→ Should save scores to ELA-Scores sheet
```

### ORF Assessment
```
1. Open [school]/orf/
2. Enter student info
3. Select passage
4. Click words as student reads
5. Export results
→ Should save to ORF sheet
```

---

## Backend Verification

### Apps Script Deployment

**For each school:**
- [ ] Code.gs deployed as Web App
- [ ] Execute as: Me
- [ ] Who has access: Anyone
- [ ] Deployment URL copied
- [ ] `setupAllSheets()` run successfully
- [ ] All 7 sheets created:
  - Math
  - Math-Drafts
  - ELA
  - ELA-Queue
  - ELA-Scores
  - ORF
  - Roster

### Test Backend Endpoints

**Test getRoster:**
```
[webhook-url]?action=getRoster
→ Should return JSON with roster data
```

**Test submitAssessment:**
```
POST to [webhook-url] with action=submitAssessment
→ Should save to Math sheet
```

**Test enqueueForAI:**
```
POST to [webhook-url] with action=enqueueForAI
→ Should add to ELA-Queue sheet
```

---

## Configuration Verification

### Webhook URLs

- [ ] Riley webhook URL configured in localStorage
- [ ] Cooper webhook URL configured in localStorage
- [ ] Johnson webhook URL configured in localStorage

**Test:**
```javascript
// In browser console
console.log(localStorage.getItem('config_riley'));
console.log(localStorage.getItem('config_cooper'));
console.log(localStorage.getItem('config_johnson'));
```

Each should show:
```json
{"webhookUrl":"https://script.google.com/...","clientId":"..."}
```

### Roster Data

- [ ] Riley roster populated with students
- [ ] Cooper roster populated with students
- [ ] Johnson roster populated with students

**Columns required:**
- StudentID
- FirstName
- LastName
- Grade (5 or 6)
- Teacher

---

## Processing Configuration

### Conservative Mode (Default)

Check in each Code.gs:
```javascript
const PROCESSING_CONFIG = {
  BATCH_SIZE: 3,
  MAX_PER_RUN: 10,
  MIN_DELAY_MS: 15000,
  THRESHOLD_TRIGGER: 10,
  HOURLY_PROCESSING: true
};
```

### Aggressive Mode (Admin)

Check in each Code.gs:
```javascript
const ADMIN_CONFIG = {
  BATCH_SIZE: 5,
  MAX_PER_RUN: 20,
  MIN_DELAY_MS: 5000
};
```

---

## Integration Tests

### End-to-End Math Test
```
1. Student submits math assessment
2. Check Math sheet has new row
3. Teacher opens grading portal
4. Sees submitted assessment
5. Grades and saves
→ Score saves successfully
```

### End-to-End ELA Test
```
1. Teacher queues 5 essays
2. Check ELA-Queue shows 5 pending
3. Run processAIQueue() or wait for hourly trigger
4. Check ELA-Queue shows 5 complete
5. Check ELA-Scores shows AI scores
6. Teacher opens grading portal
7. Sees AI suggestions (purple)
8. Accepts/modifies and verifies
→ Final scores saved
```

### End-to-End ORF Test
```
1. Enter student name
2. Select passage
3. Complete assessment
4. Export results
5. Check ORF sheet
→ Assessment data saved
```

---

## Performance Verification

### Token Usage (for 100 essays)

**Expected:**
- Conservative: ~19,000 tokens
- Aggressive: ~16,000 tokens

**Actual:** _____ tokens (check Gemini API dashboard)

### Processing Time (for 100 essays)

**Expected:**
- Conservative: ~20 minutes
- Aggressive: ~6 minutes

**Actual:** _____ minutes

### Rate Limiting

**Expected:**
- Conservative: Zero 429 errors
- Aggressive: Minimal 429 errors (auto-retried)

**Actual:** _____ errors (check Execution log)

---

## Security Verification

- [ ] Admin passwords work for settings
- [ ] Webhook URLs are correct (not test URLs)
- [ ] Gemini API keys are valid
- [ ] Google OAuth works for Classroom access
- [ ] Student data only accessible to authorized users

---

## Documentation Completeness

- [ ] README.md explains what Hybrid is
- [ ] Deployment guide has all 5 steps
- [ ] Troubleshooting section covers common issues
- [ ] Configuration modes documented
- [ ] Testing procedures documented

---

## Final Check

**All systems green?**

- [ ] Backend deployed and tested
- [ ] Frontend hosted and accessible
- [ ] Configuration complete
- [ ] Roster data populated
- [ ] All three features tested
- [ ] Documentation reviewed
- [ ] Teachers trained

**Status:** ___________________

**Ready for production?** YES / NO

**Notes:**
_________________________________________________________________
_________________________________________________________________
_________________________________________________________________

---

**If all checks pass, you're ready to deploy to students and teachers!** 🚀
