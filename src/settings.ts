export interface Settings {
  top: number;
  points: number;
  comments: number;
  age: number;
  limit: number;
}

export function readSettings(env: Env): Settings {
  return {
    top: integer("HN_TOP", env.HN_TOP, 1, 40),
    points: integer("HN_MIN_POINTS", env.HN_MIN_POINTS, 0, 10000),
    comments: integer("HN_MIN_COMMENTS", env.HN_MIN_COMMENTS, 0, 10000),
    age: integer("HN_MAX_AGE_HOURS", env.HN_MAX_AGE_HOURS, 1, 168),
    limit: integer("MAX_POSTS_PER_CHECK", env.MAX_POSTS_PER_CHECK, 1, 5),
  };
}

function integer(name: string, value: number | string, min: number, max: number): number {
  const parsed = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  if (typeof parsed !== "number" || !Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`${name} must be a whole number between ${min} and ${max}.`);
  }
  return parsed;
}
