export interface ExpectedPayment {
  tranId: string;
  amount: number;
  currency: string;
}

export const isValidProviderPayment = (
  value: unknown,
  expected: ExpectedPayment,
): boolean => {
  if (typeof value !== "object" || value === null) return false;
  const result = value as Record<string, unknown>;
  const amount = Number(result.amount);

  return (
    ["VALID", "VALIDATED"].includes(String(result.status)) &&
    result.tran_id === expected.tranId &&
    Number.isFinite(amount) &&
    amount.toFixed(2) === expected.amount.toFixed(2) &&
    String(result.currency).toUpperCase() === expected.currency.toUpperCase()
  );
};
