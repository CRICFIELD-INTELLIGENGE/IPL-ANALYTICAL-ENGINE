// Keep in step with the API's services/auction-plan/not-recommended.ts.
// Withdrawn or limited-availability lots: never recommended, and listed last in role rankings. They stay on the
// register, so a real sale can still be recorded. Lots: Jacobs 1, D Mitchell 2, Fraser-McGurk 3, Nissanka 5,
// Hasaranga 15, K Mendis 17, Bracewell 75, Meredith 82, Wiese 129.
export const NOT_RECOMMENDED: ReadonlySet<number> = new Set([1, 2, 3, 5, 15, 17, 75, 82, 129]);
