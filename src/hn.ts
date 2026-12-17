import { decodeHTML } from "entities";
import type { Settings } from "./settings.ts";

const api = "https://hacker-news.firebaseio.com/v0";

export interface Story {
  id: number;
  title: string;
  url: string | null;
  points: number;
  comments: number;
}

export function discussionUrl(id: number): string {
  return `https://news.ycombinator.com/item?id=${id}`;
}

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${api}/${path}.json`, {
    redirect: "manual",
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`Hacker News returned HTTP ${response.status}.`);
  }
  return response.json<T>();
}

export async function scanStories(settings: Settings, seen: (id: number) => boolean) {
  const ids = await getJson<number[]>("topstories");
  if (!Array.isArray(ids)) throw new Error("Hacker News returned an invalid ranking.");

  const candidates = ids.slice(0, settings.top)
    .filter((id) => Number.isSafeInteger(id) && id > 0 && !seen(id));
  const stories: Story[] = [];
  let failures = 0;
  const cutoff = Date.now() / 1000 - settings.age * 3600;

  for (let offset = 0; offset < candidates.length; offset += 6) {
    const batch = candidates.slice(offset, offset + 6);
    const results = await Promise.allSettled(batch.map((id) => loadStory(id, settings, cutoff)));
    for (const result of results) {
      if (result.status === "rejected") failures++;
      else if (result.value) stories.push(result.value);
    }
    if (stories.length >= settings.limit) break;
  }

  return { stories: stories.slice(0, settings.limit), failures };
}

interface Item {
  type?: string;
  deleted?: boolean;
  dead?: boolean;
  score?: number;
  descendants?: number;
  time?: number;
  title?: string;
  url?: string;
}

async function loadStory(id: number, settings: Settings, cutoff: number): Promise<Story | null> {
  const item = await getJson<Item | null>(`item/${id}`);
  if (!item || item.type !== "story" || item.deleted || item.dead ||
      typeof item.title !== "string" || !item.title ||
      typeof item.time !== "number" || item.time < cutoff) return null;

  const points = item.score ?? 0;
  const comments = item.descendants ?? 0;
  if (points < settings.points || comments < settings.comments) return null;
  return { id, points, comments, title: decodeHTML(item.title), url: storyUrl(item.url) };
}

function storyUrl(value?: string): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password
      ? url.href : null;
  } catch {
    return null;
  }
}
