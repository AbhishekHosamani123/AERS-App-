/**
 * Video asset metadata — verified against the bundled MP4 files
 * (ffprobe, 2026-11-04). Unknown files fall back to '/' so the UI
 * shows the authored target duration from the lesson data.
 */

export const VIDEO_DURATIONS: Record<string, number> = {
  // Module 1 · Career Clarity
  'videos/Module1/Lesson1/English.mp4': 233, // 3:53
  'videos/Module1/Lesson1/Kannada.mp4': 408, // 6:48
  'videos/Module1/Lesson2/English.mp4': 327, // 5:27
  'videos/Module1/Lesson2/Kannada.mp4': 408, // 6:48
  'videos/Module1/Lesson3/English.mp4': 542, // 9:02
  // Module 2 · Résumé Readiness
  'videos/Module2/Lesson4/English.mp4': 234, // 3:54
  // Programme outro
  'videos/Outro.mp4': 10,
};

export function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return '–';
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function videoDuration(path: string): number | undefined {
  return VIDEO_DURATIONS[path];
}
