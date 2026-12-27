/** PostgreSQL refuses invisible null characters and half an emoji, which cutting a long text can leave. */
export const json = (value: unknown) => JSON.stringify(value, (_, x) => (typeof x === "string" ? x.replaceAll("\0", "").toWellFormed() : x));
