import type { EngProject } from '../types.ts';

export const text: EngProject = {
  slug: 'sentinel', url: '/work/sentinel/', group: 'AI security', title: 'Sentinel', real: true,
  line: 'Scan an infected computer, and see what it finds, why, and what it recommends.',
  summary: 'A Windows security audit tool that finds malware, spyware and stalkerware, and uses AI to explain what it found without ever seeing the files.',
  result: { value: 'Metadata only', label: 'What the AI receives, with secrets removed first' },
  tags: ['Python', 'Claude API', 'YARA', 'React'], back: { href: '/work/', label: 'All work' },
  plain: 'A desktop application that checks a Windows computer and its external drives for malware, spyware, keyloggers, unwanted remote access, and anything using the microphone, camera or network without permission. Deterministic checks decide what is suspicious. An AI model then explains each finding in plain English.',
  facts: [['Role', 'Independent project'], ['Built with', 'Python, FastAPI, React'], ['AI', 'Claude, optional'], ['Runs on', 'Windows, locally']],
  why: [
    'Security tools tend to fail in one of two ways. Some report a name and a number that most people cannot act on. Others hand everything to an AI model and hope that it is right, and that sending it was safe.',
    'Sentinel separates the two jobs. Rules and signatures do the detection, so the result is the same with or without AI. The model only explains, and its opinion is always shown next to the score that the rules produced.'
  ],
  steps: [
    { title: 'Collect', text: 'Reads processes, startup entries, network connections, drivers, certificates, browser extensions, connected devices, and the record of every application that used the microphone or camera.' },
    { title: 'Detect', text: 'Compares them with signatures, YARA rules, vulnerable-driver lists and known techniques such as look-alike system names and hidden startup entries. Every finding gets a score and a reason.' },
    { title: 'Group', text: 'Joins related findings into one incident, so a suspicious file, its process and its network connection are read together.' },
    { title: 'Explain', text: 'Sends metadata to the model for a verdict, the most likely innocent explanation and the next steps. Uncertain or serious incidents go to a stronger model for a second review.' },
    { title: 'Decide', text: 'A person decides. Quarantine is encrypted and reversible, and nothing is deleted, changed or stopped automatically.' }
  ],
  safeguards: [
    { risk: 'Private data reaches the AI provider', prevents: 'Only metadata is sent, never file contents. Passwords, tokens and keys are stripped from command lines, and names are replaced by placeholders. Every request can be opened and read.', tested: 'Tests check that secrets are removed and that names survive the round trip only on the user’s own screen.' },
    { risk: 'A website takes control of the local application', prevents: 'The service listens on the computer itself only, with a new token for each launch and strict checks on where each request came from.', tested: 'Requests with a wrong token, a foreign origin or a forged host are rejected in the test suite.' },
    { risk: 'A click, or a hijacked page, triggers something destructive', prevents: 'Each destructive action needs its own confirmation token, valid once, for that action and those files, and only for a short time.', tested: 'Tests confirm that a token cannot be reused, moved to another file, or used after it expires.' },
    { risk: 'Quarantined malware runs, or is altered', prevents: 'Files are encrypted with AES-256-GCM, using a key protected by Windows, and are never executed.', tested: 'A test alters an encrypted file and confirms that the change is detected.' },
    { risk: 'The model is wrong, or unavailable', prevents: 'It cannot change a score or act. If its answer is malformed twice, or it declines, the rule-based result stands. Spending is capped for each scan and each month.', tested: 'Malformed answers, refusals, outages and both spending caps are all covered by tests.' }
  ],
  limits: [
    'The scan on this page examines an invented computer with a small set of rules, written for the demonstration. The real application reads a real computer and uses many more.',
    'It is an audit tool that works beside an antivirus. It does not replace one.',
    'Pattern-based checks produce false positives, which is why each finding shows the innocent explanation too.',
    'It runs on Windows only, and some checks see more when it runs as administrator.'
  ]
};
