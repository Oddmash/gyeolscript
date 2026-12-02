import type { Expression } from "./parser.ts";

export const evaluate = (expression: Expression): number => {
  if (expression.kind === "number") return expression.value;
  const left = evaluate(expression.left);
  const right = evaluate(expression.right);
  return expression.operator === "+" ? left + right : left * right;
};
