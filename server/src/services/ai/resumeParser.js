/**
 * @file CV / Resume file text extractor (PDF, DOCX, TXT, MD) and deterministic NLP/rule analyzer
 * extracting skills, role fit, experience, projects, education, ATS score, and improvement tips.
 */
const path = require('path');
const mammoth = require('mammoth');
const pdfParseModule = require('pdf-parse');
const { AppError } = require('../../utils/errors');

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.docx', '.txt', '.md']);

/** Canonical skills taxonomy with case-insensitive regex patterns handling symbols like C++, C#, Node.js. */
const SKILL_PATTERNS = [
  ['React', /\breact(?:\.?js)?\b/i],
  ['Next.js', /\bnext(?:\.?js)\b/i],
  ['TypeScript', /\btypescript\b/i],
  ['JavaScript', /\b(?:javascript|ecmascript|es6)\b/i],
  ['Node.js', /\bnode(?:\.?js)\b/i],
  ['Express', /\bexpress(?:\.?js)?\b/i],
  ['MongoDB', /\bmongodb|mongoose\b/i],
  ['PostgreSQL', /\bpostgres(?:ql)?\b/i],
  ['MySQL', /\bmysql\b/i],
  ['SQL', /\bsql\b/i],
  ['Redis', /\bredis\b/i],
  ['GraphQL', /\bgraphql\b/i],
  ['REST API', /\brest(?:ful)?\s*api\b/i],
  ['Socket.IO', /\bsocket\.?io\b/i],
  ['WebSockets', /\bwebsockets?\b/i],
  ['WebRTC', /\bwebrtc\b/i],
  ['HTML', /\bhtml5?\b/i],
  ['CSS', /\bcss3?\b/i],
  ['Tailwind CSS', /\btailwind(?:\s*css)?\b/i],
  ['Redux', /\bredux(?:\s*toolkit)?\b/i],
  ['Python', /\bpython\b/i],
  ['Django', /\bdjango\b/i],
  ['FastAPI', /\bfastapi\b/i],
  ['Flask', /\bflask\b/i],
  ['Java', /\bjava\b/i],
  ['Spring Boot', /\bspring\s*boot\b/i],
  ['C++', /(?:^|[\s,/|])c\+\+(?=$|[\s,/|.])/i],
  ['C#', /(?:^|[\s,/|])c#(?=$|[\s,/|.])/i],
  ['Go', /\bgolang\b/i],
  ['Rust', /\brust\b/i],
  ['Docker', /\bdocker\b/i],
  ['Kubernetes', /\b(?:kubernetes|k8s)\b/i],
  ['AWS', /\b(?:aws|amazon web services|ec2|s3|lambda)\b/i],
  ['Azure', /\bazure\b/i],
  ['GCP', /\b(?:gcp|google cloud)\b/i],
  ['Git', /\bgit(?:hub|lab)?\b/i],
  ['CI/CD', /\b(?:ci\/cd|github actions|jenkins)\b/i],
  ['Linux', /\blinux\b/i],
  ['Nginx', /\bnginx\b/i],
  ['Kafka', /\bkafka\b/i],
  ['Microservices', /\bmicroservices?\b/i],
  ['System Design', /\bsystem\s*design\b/i],
  ['Machine Learning', /\bmachine\s*learning\b/i],
  ['Deep Learning', /\bdeep\s*learning\b/i],
  ['TensorFlow', /\btensorflow\b/i],
  ['PyTorch', /\bpytorch\b/i],
  ['NLP', /\b(?:nlp|natural language processing)\b/i],
  ['React Native', /\breact\s*native\b/i],
  ['Flutter', /\bflutter\b/i],
  ['Android', /\bandroid\b/i],
  ['Firebase', /\bfirebase\b/i],
  ['Jest', /\bjest\b/i],
  ['Cypress', /\bcypress\b/i],
  ['Playwright', /\bplaywright\b/i],
  ['Vite', /\bvite\b/i],
  ['Webpack', /\bwebpack\b/i],
  ['JWT', /\bjwt\b/i],
];

/** Extracts text from PDF (supporting both pdf-parse v1 function and v2 PDFParse class). */
async function extractPdfText(buffer) {
  if (typeof pdfParseModule === 'function') {
    const out = await pdfParseModule(buffer);
    return out && out.text ? out.text : '';
  }
  if (pdfParseModule && typeof pdfParseModule.PDFParse === 'function') {
    const parser = new pdfParseModule.PDFParse({ data: buffer });
    try {
      const out = await parser.getText();
      return out && out.text ? out.text : String(out || '');
    } finally {
      if (typeof parser.destroy === 'function') {
        await parser.destroy().catch(() => {});
      }
    }
  }
  throw new AppError('PDF parser is unavailable on server.', 500, 'PDF_PARSER_UNAVAILABLE');
}

/**
 * Extracts normalized UTF-8 plain text from an uploaded `.pdf`, `.docx`, `.txt`, or `.md` buffer.
 */
async function extractResumeText(file) {
  if (!file || !file.buffer || file.buffer.length === 0) {
    throw new AppError('Please attach a valid CV/Resume file.', 400, 'MISSING_RESUME_FILE');
  }

  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new AppError(
      'Unsupported CV format. Please upload a PDF, DOCX, TXT, or MD file.',
      400,
      'INVALID_RESUME_FILE'
    );
  }

  let raw = '';
  try {
    if (ext === '.pdf') {
      raw = await extractPdfText(file.buffer);
    } else if (ext === '.docx') {
      const result = await mammoth.extractRawText({ buffer: file.buffer });
      raw = result && result.value ? result.value : '';
    } else {
      raw = file.buffer.toString('utf8');
    }
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(
      'Could not read this CV file. Please make sure it is not password-protected or corrupted.',
      400,
      'RESUME_PARSE_FAILED'
    );
  }

  const normalized = String(raw || '')
    .replace(/\r\n/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (normalized.length < 30) {
    throw new AppError(
      'Could not extract readable text from this CV. Please upload a text-based PDF, DOCX, or TXT resume.',
      400,
      'EMPTY_RESUME_TEXT'
    );
  }

  return normalized.slice(0, 25000);
}

/** Infers the strongest target role title from detected technical skills. */
function inferRoleHint(skills, text) {
  const has = (name) => skills.includes(name);
  const hasFrontend = has('React') || has('Next.js') || has('Redux') || has('Tailwind CSS') || has('HTML');
  const hasBackend =
    has('Node.js') || has('Express') || has('Spring Boot') || has('Django') || has('FastAPI') || has('Java');
  const hasMl = has('Machine Learning') || has('Deep Learning') || has('TensorFlow') || has('PyTorch') || has('NLP');
  const hasDevops = has('Docker') && (has('Kubernetes') || has('AWS') || has('CI/CD'));
  const hasMobile = has('React Native') || has('Flutter') || has('Android');

  if (hasFrontend && hasBackend) return 'Full-Stack Developer';
  if (hasMl) return 'AI / Machine Learning Engineer';
  if (hasDevops) return 'DevOps / Cloud Engineer';
  if (hasMobile && !hasBackend) return 'Mobile App Developer';
  if (hasBackend) return 'Backend Developer';
  if (hasFrontend) return 'Frontend Developer';
  if (/\bfull[- ]?stack\b/i.test(text)) return 'Full-Stack Developer';
  return 'Software Developer';
}

/** Extracts candidate years of experience (e.g. "3+ years") or "Fresher / Entry-Level". */
function extractExperienceYears(text) {
  const match = String(text || '').match(/(\d{1,2})\s*\+?\s*(?:years?|yrs?)\s*(?:of)?\s*(?:experience|exp)?/i);
  if (match) return `${match[1]}+ years`;
  if (/\b(?:intern|internship|trainee)\b/i.test(text)) return 'Internship / Entry-Level';
  return 'Fresher / Entry-Level';
}

/** Extracts up to 5 concise project highlights or bullets from the CV text. */
function extractProjects(lines) {
  const projects = [];
  let inProjectSection = false;

  for (const rawLine of lines) {
    const line = rawLine.replace(/^[-*•\u2022]\s*/, '').trim();
    if (!line || line.length < 12) continue;

    if (/^(projects?|key projects?|personal projects?)\s*:?$/i.test(line)) {
      inProjectSection = true;
      continue;
    }
    if (/^(education|skills|experience|work experience|certifications|summary|achievements)\s*:?$/i.test(line)) {
      inProjectSection = false;
      continue;
    }

    const looksLikeProject =
      inProjectSection || /\b(project|built|developed|architected|engineered|created)\b/i.test(line);
    if (looksLikeProject && line.length <= 180) {
      projects.push(line);
    }
    if (projects.length >= 5) break;
  }

  return projects;
}

/** Extracts up to 3 education cues from CV lines. */
function extractEducation(lines) {
  const eduRe = /\b(b\.?tech|b\.?e\.?|m\.?tech|bca|mca|b\.?sc|m\.?sc|bachelor|master|university|institute of technology|college)\b/i;
  const results = [];
  for (const rawLine of lines) {
    const line = rawLine.replace(/^[-*•\u2022]\s*/, '').trim();
    if (line.length >= 8 && line.length <= 140 && eduRe.test(line)) {
      results.push(line);
      if (results.length >= 3) break;
    }
  }
  return results;
}

/**
 * Analyzes plain resume text to extract skills, projects, education, section checks,
 * deterministic ATS score (0-100), strengths, and concrete improvement advice.
 */
function analyzeResumeText(rawText) {
  const text = String(rawText || '');
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);

  const skills = [];
  for (const [label, regex] of SKILL_PATTERNS) {
    if (regex.test(text)) skills.push(label);
  }

  const projects = extractProjects(lines);
  const education = extractEducation(lines);
  const roleHint = inferRoleHint(skills, text);
  const experienceYears = extractExperienceYears(text);

  const sections = {
    hasSummary: /\b(summary|objective|profile|about me)\b/i.test(text),
    hasSkills: skills.length >= 3 || /\bskills\b/i.test(text),
    hasProjects: projects.length > 0 || /\bprojects?\b/i.test(text),
    hasExperience: /\b(experience|employment|internship|worked at|engineer|developer)\b/i.test(text),
    hasEducation: education.length > 0 || /\beducation\b/i.test(text),
    hasMetrics: /\b\d+\s*(%|x|ms|users|clients|requests|k|m)\b|\b(reduced|increased|improved|boosted|saved)\b/i.test(text),
  };

  // Compute deterministic ATS readiness score out of 100
  let atsScore = 22;
  atsScore += Math.min(skills.length * 4, 28);
  if (sections.hasSummary) atsScore += 8;
  if (sections.hasProjects) atsScore += 12;
  if (sections.hasExperience) atsScore += 10;
  if (sections.hasEducation) atsScore += 8;
  if (sections.hasMetrics) atsScore += 12;
  atsScore = Math.min(atsScore, 98);

  const strengths = [];
  if (skills.length >= 5) strengths.push(`Strong keyword coverage (${skills.length} technical skills detected).`);
  if (sections.hasProjects) strengths.push('Hands-on projects are visible to recruiters.');
  if (sections.hasMetrics) strengths.push('Includes quantified results or impact action verbs.');
  if (sections.hasExperience) strengths.push(`Clear practical experience indicator (${experienceYears}).`);
  if (strengths.length === 0) strengths.push('Clean readable text format that ATS parsers can scan.');

  const improvements = [];
  if (skills.length < 5) improvements.push('Add a dedicated "Technical Skills" section with clear stack keywords.');
  if (!sections.hasMetrics) {
    improvements.push('Quantify achievements with numbers (e.g., "Reduced API latency by 35%", "Served 5k+ users").');
  }
  if (!sections.hasProjects) improvements.push('Add 2-3 key projects with Tech Stack + Problem Solved + Outcome.');
  if (!sections.hasSummary) improvements.push('Include a crisp 2-line Professional Summary at the top tailored to your target role.');
  if (!sections.hasEducation) improvements.push('Ensure Education degree, college/university, and graduation year are listed clearly.');

  return {
    skills,
    roleHint,
    experienceYears,
    projects,
    education,
    sections,
    atsScore,
    strengths,
    improvements,
  };
}

module.exports = {
  extractResumeText,
  analyzeResumeText,
};
