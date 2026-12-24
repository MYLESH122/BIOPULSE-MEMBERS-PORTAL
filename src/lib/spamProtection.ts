export interface MathChallenge {
  a: number;
  b: number;
  question: string;
  answer: number;
}

export function generateMathChallenge(): MathChallenge {
  const a = Math.floor(Math.random() * 9) + 2; // 2..10
  const b = Math.floor(Math.random() * 9) + 1; // 1..9
  return {
    a,
    b,
    question: `${a} + ${b}`,
    answer: a + b,
  };
}

const RATE_LIMIT_KEY_PREFIX = 'biopulse_submit_cooldown_';
const COOLDOWN_MS = 60_000; // 60 seconds between submissions
const MIN_FORM_TIME_MS = 3_000; // 3 seconds minimum human fill time

export function validateSpamChecks(params: {
  formKey: string;
  honeypotValue: string;
  formLoadedAt: number;
  challengeExpected: number;
  challengeInput: string;
}): string | null {
  // 1. Honeypot check (bots fill hidden fields)
  if (params.honeypotValue.trim() !== '') {
    return 'Submission blocked by automated spam filter.';
  }

  // 2. Minimum interaction time check
  if (Date.now() - params.formLoadedAt < MIN_FORM_TIME_MS) {
    return 'Please take a moment to review your details before submitting.';
  }

  // 3. Human math verification
  const parsed = Number(params.challengeInput.trim());
  if (!Number.isFinite(parsed) || parsed !== params.challengeExpected) {
    return 'Incorrect verification answer. Please solve the math check.';
  }

  // 4. Client-side cooldown rate limiting
  try {
    const lastSubmit = localStorage.getItem(`${RATE_LIMIT_KEY_PREFIX}${params.formKey}`);
    if (lastSubmit) {
      const elapsed = Date.now() - Number(lastSubmit);
      if (elapsed < COOLDOWN_MS) {
        const remaining = Math.ceil((COOLDOWN_MS - elapsed) / 1000);
        return `Please wait ${remaining}s before submitting again.`;
      }
    }
  } catch {
    // Ignore localStorage restrictions
  }

  return null;
}

export function markSubmissionTimestamp(formKey: string): void {
  try {
    localStorage.setItem(`${RATE_LIMIT_KEY_PREFIX}${formKey}`, String(Date.now()));
  } catch {
    // Ignore localStorage restrictions
  }
}
