// KK Pest Control — settings shared by the office system (index.html) and the technician app (tech.html).
// Fill in the two Supabase lines from Supabase → Project Settings → API.
// Leave them as they are to run the office system on one device only (no technician app).
window.KKPC = {
  SUPABASE_URL: "https://YOUR-PROJECT.supabase.co",
  SUPABASE_ANON_KEY: "YOUR-ANON-PUBLIC-KEY",
  CURRENCY: "RM",
  REQUIRE_PHOTOS: 1,          // minimum site photos before a technician can finish a job
  REQUIRE_REPORT_PHOTOS: 0,   // minimum photos of a paper report (0 = paper report optional; the digital report replaces it)
  REQUIRE_SIGNATURE: true,    // customer must sign the digital service report before the job can be finished
  REVIEW_BONUS: 2,            // RM extra for an optional customer review, counted once the office approves it
  BLUR_THRESHOLD: 40,         // higher = stricter blur check on report photos
  LOGIN_DOMAIN: "techs.kkpc.app", // technicians type a username; it becomes username@this-domain
  TRACK_EVERY_SECONDS: 20,
  REQUIRE_CLOCK_IN: true,     // technicians must clock in before starting a job
  FACE_MATCH_THRESHOLD: 0.5,  // lower = stricter (0.45–0.55 is typical)
  MAX_FACE_TRIES: 3,          // after this many failed tries, the clock-in goes to the office for manual approval
  FACE_MODEL_URL: "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.12/model/",
  DEMO_FACE: false,           // true = simulate the camera (for demos only)
  MAP_CENTER: [5.9804, 116.0735]  // Kota Kinabalu
};
