// Mock AI so the app works without an API key (great for demos and free development).
// Token counts are realistic estimates so the cost dashboard still shows sensible numbers.

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export const SAMPLE_CODE = `def factorial(n):
    # base case: stop the recursion
    if n == 0:
        return 1
    return n * factorial(n - 1)

numbers = [3, 5, 7]
results = {num: factorial(num) for num in numbers}

for num, value in results.items():
    print(f"{num}! = {value}")`;

export async function mockCapture() {
  await wait(900);
  return {
    text: `LANGUAGE: python\n${SAMPLE_CODE}`,
    usage: { input_tokens: 1600, output_tokens: 120 },
  };
}

const KNOWN = {
  factorial:
    "factorial is a function that multiplies a number by every whole number below it (5! = 5 × 4 × 3 × 2 × 1). Here it does that by calling itself with n - 1 until it reaches 0.",
  "base case":
    "The base case is the condition that stops a recursive function from calling itself forever. Here, when n reaches 0 the function returns 1 instead of calling factorial again.",
  "factorial(n - 1)":
    "This is the recursive call: the function calls itself with a smaller number. Each call waits for the next one to finish, then multiplies the result by n.",
  items:
    ".items() gives you each key and value of a dictionary together, so the loop can use both num and value at the same time.",
  "f\"":
    "An f-string lets you put variables straight inside text using {curly braces}. Python replaces {num} and {value} with their actual values when printing.",
  "{num: factorial(num) for num in numbers}":
    "This is a dictionary comprehension: a one-line way to build a dictionary. For each number in the list it stores the number as the key and its factorial as the value.",
};

export async function mockExplain({ selection, tier, question }) {
  await wait(tier === "quick" ? 500 : 1100);
  const key = Object.keys(KNOWN).find((k) => selection.includes(k) || k.includes(selection.trim()));
  let answer;
  if (question) {
    answer = `(Mock follow-up) Good question about "${question}". With a real API key, the stronger model answers this using the highlighted code as context.`;
  } else if (key) {
    answer = KNOWN[key];
    if (tier === "deep") {
      answer +=
        "\n\nThink of it like this: each step hands a smaller version of the same problem to the next step, and the answers are combined on the way back. (Mock deep explanation; add an API key for real ones.)";
    }
  } else {
    answer = `(Mock ${tier} explanation) "${selection.slice(0, 60)}" would be explained here in ${
      tier === "quick" ? "2-3 simple sentences" : "more depth with an example"
    }. Add your AI key to the server's .env file to get real explanations.`;
  }
  const usage = tier === "quick" ? { input_tokens: 260, output_tokens: 90 } : { input_tokens: 420, output_tokens: 260 };
  return { text: answer, usage };
}

export async function mockGuide() {
  await wait(900);
  return {
    summary: "(Demo) This is where a short summary of the material appears. Add an AI key to get a real one.",
    concepts: [
      { name: "Recursion", explanation: "A function that calls itself on a smaller problem.", important: true },
      { name: "Base case", explanation: "The condition that stops the calls.", important: false },
    ],
    mustKnow: ["Every recursive function needs a base case."],
    practice: [{ question: "What happens without a base case?", answer: "The calls never stop and the stack overflows." }],
  };
}

export async function mockTypes(questions) {
  const rules = [
    ["compare", /differen|same as|\bvs\b/i],
    ["example", /example/i],
    ["why", /\bwhy\b/i],
    ["use", /\bwhen\b|\bwhere\b/i],
    ["how", /\bhow\b/i],
    ["meaning", /\bwhat\b|\bmean/i],
  ];
  return { answers: questions.map((q) => ({ id: q.id, type: rules.find(([, r]) => r.test(q.question))?.[0] ?? "other" })) };
}

export async function mockPlan() {
  await wait(900);
  return {
    level: "(Demo) A description of your class's level appears here. Add an AI key to get a real one.",
    concepts: [
      {
        concept: "Base case",
        confusion: "Why the function has to stop.",
        explain: "Compare it to walking down stairs: you stop when there are no stairs left.",
        deeper: "Show what the call stack looks like with and without it.",
        check: "What would factorial(-1) do?",
      },
    ],
  };
}
