# AERS Journey Videos — Drop-in Manifest

Expected layout (served at `videos/...` relative to BASE_URL by Vite `public/`):

```
public/videos/
  Module1/Lesson1/English.mp4 + Kannada.mp4  (present)
  Module1/Lesson2/English.mp4 + Kannada.mp4  (present)
  Module1/Lesson3/English.mp4                (present; Kannada expected)
  Module1/Lesson4/                           (empty — drop here when ready)
  Module2/Lesson4/English.mp4                (present)
  Module2/Lesson1..3/                        (empty — drop here when ready)
  Module3/Lesson1..4/                        (empty — drop here when ready)
  Module4/Lesson1..4/                        (empty — drop here when ready)
  Module5/Lesson1..4/                        (empty — drop here when ready)
  Module6/Lesson1..4/                        (empty — drop here when ready)
  Outro.mp4                                  (present)
```

Path mapping in `LessonDetailScreen.tsx` (BASE_URL-relative so it resolves
identically on web and inside the Android APK assets):

```
`${import.meta.env.BASE_URL}videos/Module${moduleId}/Lesson${lessonInModule}/${language === 'kn' ? 'Kannada' : 'English'}.mp4`
  where moduleId = 1..6, lessonInModule = 1..4, levelId = 1..24
```

Level → (module, lesson) mapping:
  levelId 1–4 → Module 1, Lessons 1–4
  levelId 5–8 → Module 2, Lessons 1–4
  levelId 9–12 → Module 3, Lessons 1–4
  levelId 13–16 → Module 4, Lessons 1–4
  levelId 17–20 → Module 5, Lessons 1–4
  levelId 21–24 → Module 6, Lessons 1–4

Behaviour: `CustomVideoPlayer` is used for every level. On load error it falls
back to transcript + simulated progress (no dead end). Gate stays 90% in both
modes. Adding a new video requires no code change — drop it in the matching
folder, then rebuild the APK (videos are bundled into android assets at build
time).

Keep `Video/` (repo root) as the master mirror and copy new files here.
