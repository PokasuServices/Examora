/**
 * A realistic institute to try the product with real-looking people
 * (local development only; never runs in production).
 *
 * The demo client is presented as "Vijay Design Studio" (VDS), with its
 * head office in Pune and a second centre in Nashik:
 *
 * - 1 admin (both centres), 2 coordinators (one per centre), 4 mentors
 *   (two per centre) and 20 students (12 in Pune, 8 in Nashik);
 * - four batches with timetables, mentors and five weeks of attendance;
 * - fee plans, an account per student and a payment history that fits
 *   their story (paid in full, on time, late, overdue, a bounced cheque);
 * - every student with their own story: a topper, steady learners, average
 *   ones, some who struggle, one who has stopped coming, two who just joined —
 *   each with different lesson progress, quiz scores, daily-quiz habit,
 *   attendance and XP.
 *
 * Everyone shares the local demo password (DEV_SEED_PASSWORD). Re-runnable:
 * deterministic ids, upserts and skip-duplicates throughout.
 */
import { createHash } from "node:crypto";
import { DEMO_CLIENT_ID, DEMO_INSTITUTE_ID } from "@examora/tenancy";
import type { Prisma, PrismaClient, RoleName } from "../generated/client/index.js";
import { deterministicUuid } from "./seed-id.js";

const sid = (label: string) => deterministicUuid("examora-people", label);

export const PEOPLE_DOMAIN = "vds.test";
export const INSTITUTE_NAME = "Vijay Design Studio";
/** Where these accounts lived before the client was renamed (moved, not duplicated). */
const OLD_DOMAINS = ["rangrekha.test"];
const PUNE = DEMO_INSTITUTE_ID;
const NASHIK = sid("institute:nashik");

const MINUTE = 60_000;
const DAY = 86_400_000;
const NOW = Date.now();

// ------------------------------------------------------------------ helpers

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Deterministic random numbers in [0, 1) for a label. */
function rng(label: string): () => number {
  let a = hash(label) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const round2 = (n: number) => Math.round(n * 100) / 100;
const daysAgo = (n: number) => new Date(NOW - n * DAY);

function todayIndia(): Date {
  const ist = new Date(NOW + 330 * MINUTE);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
}

// ------------------------------------------------------------------- people

/** How a student behaves; drives every piece of their activity. */
interface Persona {
  label: string;
  /** Share of answers right. */
  skill: number;
  /** Share of the course they have worked through. */
  progress: number;
  /** Share of classes attended. */
  attendance: number;
  /** Share of days they play the daily quiz. */
  daily: number;
  /** Days since they joined. */
  joined: number;
  /** Stopped coming in the last weeks. */
  dropped?: boolean;
}

const PERSONAS = {
  topper: {
    label: "topper",
    skill: 0.9,
    progress: 0.95,
    attendance: 0.97,
    daily: 0.9,
    joined: 120,
  },
  steady: {
    label: "steady",
    skill: 0.76,
    progress: 0.75,
    attendance: 0.9,
    daily: 0.7,
    joined: 110,
  },
  average: {
    label: "average",
    skill: 0.62,
    progress: 0.55,
    attendance: 0.82,
    daily: 0.5,
    joined: 100,
  },
  struggling: {
    label: "struggling",
    skill: 0.42,
    progress: 0.4,
    attendance: 0.72,
    daily: 0.35,
    joined: 95,
  },
  atRisk: {
    label: "at risk",
    skill: 0.5,
    progress: 0.25,
    attendance: 0.55,
    daily: 0.15,
    joined: 90,
    dropped: true,
  },
  newJoiner: { label: "new", skill: 0.6, progress: 0.1, attendance: 0.9, daily: 0.6, joined: 9 },
} satisfies Record<string, Persona>;

interface Person {
  key: string;
  firstName: string;
  lastName: string;
  role: RoleName;
  instituteId: string | null;
  phone: string;
  /** Students only. */
  persona?: Persona;
  batch?: BatchKey;
  examYear?: number;
  dob?: string;
  guardian?: string;
  specialization?: string;
  bio?: string;
}

type BatchKey = "pune-nid" | "pune-nift" | "nashik-uceed" | "nashik-nid";

const P = PERSONAS;

export const PEOPLE: Person[] = [
  // Admin: runs both centres.
  {
    key: "meera.kulkarni",
    firstName: "Meera",
    lastName: "Kulkarni",
    role: "ADMINISTRATOR",
    instituteId: null,
    phone: "+91 98220 41870",
  },
  // Coordinators: one per centre.
  {
    key: "rohan.deshpande",
    firstName: "Rohan",
    lastName: "Deshpande",
    role: "COORDINATOR",
    instituteId: PUNE,
    phone: "+91 98903 12645",
  },
  {
    key: "sneha.patil",
    firstName: "Sneha",
    lastName: "Patil",
    role: "COORDINATOR",
    instituteId: NASHIK,
    phone: "+91 97655 20931",
  },
  // Mentors: two per centre.
  {
    key: "ananya.iyer",
    firstName: "Ananya",
    lastName: "Iyer",
    role: "MENTOR",
    instituteId: PUNE,
    phone: "+91 99230 77412",
    specialization: "Design aptitude & sketching",
    bio: "NID alumna (Product Design). Teaches observation drawing and design thinking.",
  },
  {
    key: "kabir.mehta",
    firstName: "Kabir",
    lastName: "Mehta",
    role: "MENTOR",
    instituteId: PUNE,
    phone: "+91 98811 56093",
    specialization: "NIFT GAT & creative ability",
    bio: "Fashion communication graduate; eight years coaching NIFT aspirants.",
  },
  {
    key: "farah.sheikh",
    firstName: "Farah",
    lastName: "Sheikh",
    role: "MENTOR",
    instituteId: NASHIK,
    phone: "+91 90110 38264",
    specialization: "UCEED reasoning & visualisation",
    bio: "IIT Bombay M.Des. Loves spatial puzzles and mock-test analysis.",
  },
  {
    key: "vikram.joshi",
    firstName: "Vikram",
    lastName: "Joshi",
    role: "MENTOR",
    instituteId: NASHIK,
    phone: "+91 94221 60587",
    specialization: "Drawing & studio test",
    bio: "Practising illustrator; runs the evening studio sessions.",
  },
  // Students — Pune, NID weekend batch.
  {
    key: "aarav.shah",
    firstName: "Aarav",
    lastName: "Shah",
    role: "STUDENT",
    instituteId: PUNE,
    phone: "+91 98500 11427",
    persona: P.topper,
    batch: "pune-nid",
    examYear: 2027,
    dob: "2008-03-14",
    guardian: "Nilesh Shah",
  },
  {
    key: "diya.nair",
    firstName: "Diya",
    lastName: "Nair",
    role: "STUDENT",
    instituteId: PUNE,
    phone: "+91 98501 22538",
    persona: P.steady,
    batch: "pune-nid",
    examYear: 2027,
    dob: "2008-07-02",
    guardian: "Lakshmi Nair",
  },
  {
    key: "ishaan.rao",
    firstName: "Ishaan",
    lastName: "Rao",
    role: "STUDENT",
    instituteId: PUNE,
    phone: "+91 98502 33649",
    persona: P.average,
    batch: "pune-nid",
    examYear: 2027,
    dob: "2007-11-21",
    guardian: "Prakash Rao",
  },
  {
    key: "kavya.menon",
    firstName: "Kavya",
    lastName: "Menon",
    role: "STUDENT",
    instituteId: PUNE,
    phone: "+91 98503 44750",
    persona: P.struggling,
    batch: "pune-nid",
    examYear: 2027,
    dob: "2008-01-09",
    guardian: "Suresh Menon",
  },
  {
    key: "arjun.bhat",
    firstName: "Arjun",
    lastName: "Bhat",
    role: "STUDENT",
    instituteId: PUNE,
    phone: "+91 98504 55861",
    persona: P.atRisk,
    batch: "pune-nid",
    examYear: 2027,
    dob: "2007-09-30",
    guardian: "Geeta Bhat",
  },
  {
    key: "saanvi.gupta",
    firstName: "Saanvi",
    lastName: "Gupta",
    role: "STUDENT",
    instituteId: PUNE,
    phone: "+91 98505 66972",
    persona: P.newJoiner,
    batch: "pune-nid",
    examYear: 2028,
    dob: "2009-04-18",
    guardian: "Rajat Gupta",
  },
  // Pune, NIFT evening batch.
  {
    key: "vihaan.reddy",
    firstName: "Vihaan",
    lastName: "Reddy",
    role: "STUDENT",
    instituteId: PUNE,
    phone: "+91 98506 78083",
    persona: P.steady,
    batch: "pune-nift",
    examYear: 2027,
    dob: "2008-05-27",
    guardian: "Srinivas Reddy",
  },
  {
    key: "myra.kapoor",
    firstName: "Myra",
    lastName: "Kapoor",
    role: "STUDENT",
    instituteId: PUNE,
    phone: "+91 98507 89194",
    persona: P.topper,
    batch: "pune-nift",
    examYear: 2027,
    dob: "2008-02-11",
    guardian: "Anjali Kapoor",
  },
  {
    key: "advait.joshi",
    firstName: "Advait",
    lastName: "Joshi",
    role: "STUDENT",
    instituteId: PUNE,
    phone: "+91 98508 90205",
    persona: P.average,
    batch: "pune-nift",
    examYear: 2027,
    dob: "2007-12-05",
    guardian: "Mandar Joshi",
  },
  {
    key: "tara.fernandes",
    firstName: "Tara",
    lastName: "Fernandes",
    role: "STUDENT",
    instituteId: PUNE,
    phone: "+91 98509 01316",
    persona: P.average,
    batch: "pune-nift",
    examYear: 2028,
    dob: "2009-06-23",
    guardian: "Clara Fernandes",
  },
  {
    key: "neil.kulkarni",
    firstName: "Neil",
    lastName: "Kulkarni",
    role: "STUDENT",
    instituteId: PUNE,
    phone: "+91 98510 12427",
    persona: P.struggling,
    batch: "pune-nift",
    examYear: 2027,
    dob: "2008-08-16",
    guardian: "Shubhangi Kulkarni",
  },
  {
    key: "zara.khan",
    firstName: "Zara",
    lastName: "Khan",
    role: "STUDENT",
    instituteId: PUNE,
    phone: "+91 98511 23538",
    persona: P.steady,
    batch: "pune-nift",
    examYear: 2027,
    dob: "2008-10-04",
    guardian: "Imran Khan",
  },
  // Nashik, UCEED weekend batch.
  {
    key: "reyansh.pawar",
    firstName: "Reyansh",
    lastName: "Pawar",
    role: "STUDENT",
    instituteId: NASHIK,
    phone: "+91 97300 34649",
    persona: P.topper,
    batch: "nashik-uceed",
    examYear: 2027,
    dob: "2008-03-29",
    guardian: "Sandeep Pawar",
  },
  {
    key: "anika.jadhav",
    firstName: "Anika",
    lastName: "Jadhav",
    role: "STUDENT",
    instituteId: NASHIK,
    phone: "+91 97301 45750",
    persona: P.average,
    batch: "nashik-uceed",
    examYear: 2027,
    dob: "2008-09-12",
    guardian: "Swati Jadhav",
  },
  {
    key: "om.shinde",
    firstName: "Om",
    lastName: "Shinde",
    role: "STUDENT",
    instituteId: NASHIK,
    phone: "+91 97302 56861",
    persona: P.struggling,
    batch: "nashik-uceed",
    examYear: 2027,
    dob: "2007-10-19",
    guardian: "Dattatray Shinde",
  },
  {
    key: "riya.chavan",
    firstName: "Riya",
    lastName: "Chavan",
    role: "STUDENT",
    instituteId: NASHIK,
    phone: "+91 97303 67972",
    persona: P.steady,
    batch: "nashik-uceed",
    examYear: 2028,
    dob: "2009-01-25",
    guardian: "Vaishali Chavan",
  },
  // Nashik, NID evening batch.
  {
    key: "yash.more",
    firstName: "Yash",
    lastName: "More",
    role: "STUDENT",
    instituteId: NASHIK,
    phone: "+91 97304 78083",
    persona: P.average,
    batch: "nashik-nid",
    examYear: 2027,
    dob: "2008-06-07",
    guardian: "Ganesh More",
  },
  {
    key: "ira.bhosale",
    firstName: "Ira",
    lastName: "Bhosale",
    role: "STUDENT",
    instituteId: NASHIK,
    phone: "+91 97305 89194",
    persona: P.steady,
    batch: "nashik-nid",
    examYear: 2027,
    dob: "2008-11-30",
    guardian: "Prajakta Bhosale",
  },
  {
    key: "aditya.wagh",
    firstName: "Aditya",
    lastName: "Wagh",
    role: "STUDENT",
    instituteId: NASHIK,
    phone: "+91 97306 90205",
    persona: P.atRisk,
    batch: "nashik-nid",
    examYear: 2027,
    dob: "2007-08-13",
    guardian: "Kishor Wagh",
  },
  {
    key: "navya.gaikwad",
    firstName: "Navya",
    lastName: "Gaikwad",
    role: "STUDENT",
    instituteId: NASHIK,
    phone: "+91 97307 01316",
    persona: P.newJoiner,
    batch: "nashik-nid",
    examYear: 2028,
    dob: "2009-02-20",
    guardian: "Rupali Gaikwad",
  },
];

export const emailOf = (p: Person) => `${p.key}@${PEOPLE_DOMAIN}`;

const BATCHES: Record<
  BatchKey,
  {
    name: string;
    batch: string;
    course: string;
    instituteId: string;
    mentor: string;
    mode: string;
    location: string;
    slots: { day: number; start: string; end: string }[];
  }
> = {
  "pune-nid": {
    name: "NID 2027 – Weekend (Pune)",
    batch: "Weekend",
    course: "NID UG | UCEED",
    instituteId: PUNE,
    mentor: "ananya.iyer",
    mode: "OFFLINE",
    location: "Studio 2, Deccan Gymkhana centre",
    slots: [
      { day: 6, start: "10:00", end: "13:00" },
      { day: 0, start: "10:00", end: "13:00" },
    ],
  },
  "pune-nift": {
    name: "NIFT 2027 – Evening (Pune)",
    batch: "Evening",
    course: "NIFT Entrance Preparation",
    instituteId: PUNE,
    mentor: "kabir.mehta",
    mode: "OFFLINE",
    location: "Room 4, Deccan Gymkhana centre",
    slots: [
      { day: 2, start: "17:30", end: "19:30" },
      { day: 4, start: "17:30", end: "19:30" },
    ],
  },
  "nashik-uceed": {
    name: "UCEED 2027 – Weekend (Nashik)",
    batch: "Weekend",
    course: "UCEED Complete Preparation",
    instituteId: NASHIK,
    mentor: "farah.sheikh",
    mode: "OFFLINE",
    location: "Studio A, College Road centre",
    slots: [
      { day: 6, start: "15:00", end: "18:00" },
      { day: 0, start: "15:00", end: "18:00" },
    ],
  },
  "nashik-nid": {
    name: "NID 2027 – Evening (Nashik)",
    batch: "Evening",
    course: "NID UG | UCEED",
    instituteId: NASHIK,
    mentor: "vikram.joshi",
    mode: "ONLINE",
    location: "Online (Google Meet)",
    slots: [
      { day: 1, start: "18:30", end: "20:00" },
      { day: 3, start: "18:30", end: "20:00" },
      { day: 5, start: "18:30", end: "20:00" },
    ],
  },
};

const SEED_QUIZ_TYPES = new Set(["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE"]);

// --------------------------------------------------------------------- seed

export async function seedPeople(
  prisma: PrismaClient,
  roleIdByName: Map<RoleName, string>,
  passwordHash: string,
): Promise<string> {
  // The institute behind the demo client gets a real name and a second centre.
  const current = await prisma.client.findUniqueOrThrow({ where: { id: DEMO_CLIENT_ID } });
  await prisma.client.update({
    where: { id: DEMO_CLIENT_ID },
    // Branding only when unset, so changes made in the app survive a re-seed.
    data: {
      name: INSTITUTE_NAME,
      ...(current.shortName ? {} : { shortName: "VDS" }),
      ...(current.brandColor ? {} : { brandColor: "teal" }),
    },
  });
  await prisma.institute.update({
    where: { id: PUNE },
    data: { name: "Pune – Deccan Gymkhana", city: "Pune" },
  });
  // Short centre codes: fee receipts are numbered with them (PUNE-DG/26-27/0001).
  await prisma.institute.updateMany({
    where: { id: PUNE, code: "head-office" },
    data: { code: "pune-dg" },
  });
  await prisma.institute.updateMany({
    where: { id: NASHIK, code: "nashik-college-road" },
    data: { code: "nashik-cr" },
  });
  await prisma.institute.upsert({
    where: { id: NASHIK },
    update: {},
    create: {
      id: NASHIK,
      clientId: DEMO_CLIENT_ID,
      name: "Nashik – College Road",
      code: "nashik-cr",
      city: "Nashik",
    },
  });

  // ---- accounts
  const idOf = new Map<string, string>();
  for (const p of PEOPLE) {
    for (const old of OLD_DOMAINS) {
      await prisma.user.updateMany({
        where: { email: `${p.key}@${old}` },
        data: { email: emailOf(p) },
      });
    }
    const joined = p.persona ? daysAgo(p.persona.joined) : daysAgo(200);
    const user = await prisma.user.upsert({
      where: { email: emailOf(p) },
      update: {
        passwordHash,
        firstName: p.firstName,
        lastName: p.lastName,
        instituteId: p.instituteId,
      },
      create: {
        id: sid(`user:${p.key}`),
        email: emailOf(p),
        passwordHash,
        firstName: p.firstName,
        lastName: p.lastName,
        instituteId: p.instituteId,
        status: "ACTIVE",
        emailVerifiedAt: joined,
        phone: p.phone,
        dateOfBirth: p.dob ? new Date(p.dob) : null,
        examYear: p.examYear ?? null,
        guardianName: p.guardian ?? null,
        guardianPhone: p.guardian
          ? p.phone.replace(/\d{3}$/, (d) => String((Number(d) + 311) % 1000).padStart(3, "0"))
          : null,
        consentVersion: "2026-01",
        consentChannel: "web",
        consentedAt: joined,
        createdAt: joined,
      },
    });
    idOf.set(p.key, user.id);
    const roleId = roleIdByName.get(p.role);
    if (roleId) {
      await prisma.userRole.upsert({
        where: { userId_roleId: { userId: user.id, roleId } },
        update: {},
        create: { userId: user.id, roleId, assignedAt: joined },
      });
    }
    if (p.role === "MENTOR") {
      await prisma.mentorProfile.upsert({
        where: { userId: user.id },
        update: {},
        create: {
          userId: user.id,
          specialization: p.specialization ?? null,
          bio: p.bio ?? null,
          maxStudents: 25,
        },
      });
    }
  }
  const students = PEOPLE.filter((p) => p.role === "STUDENT");
  const adminId = idOf.get("meera.kulkarni")!;

  // ---- courses, licences and batches
  const courses = await prisma.course.findMany({
    where: {
      title: { in: [...new Set(Object.values(BATCHES).map((b) => b.course))] },
      status: "PUBLISHED",
      deletedAt: null,
    },
    select: { id: true, title: true },
  });
  const courseId = new Map(courses.map((c) => [c.title, c.id]));
  const published = await prisma.course.findMany({
    where: { status: "PUBLISHED", deletedAt: null },
    select: { id: true },
  });
  await prisma.enrollment.createMany({
    data: students.flatMap((s) =>
      published.map((c) => ({
        userId: idOf.get(s.key)!,
        courseId: c.id,
        status: "ACTIVE" as const,
        source: "ADMIN_GRANT" as const,
        enrolledAt: daysAgo(s.persona!.joined),
      })),
    ),
    skipDuplicates: true,
  });

  const today = todayIndia();
  let sessions = 0;
  let marks = 0;
  for (const [key, b] of Object.entries(BATCHES) as [BatchKey, (typeof BATCHES)[BatchKey]][]) {
    const cohortId = sid(`batch:${key}`);
    await prisma.cohort.upsert({
      where: { id: cohortId },
      update: {},
      create: {
        id: cohortId,
        instituteId: b.instituteId,
        name: b.name,
        batch: b.batch,
        courseId: courseId.get(b.course) ?? null,
        mode: b.mode,
        schedule: b.slots,
        location: b.mode === "ONLINE" ? null : b.location,
        meetingUrl: b.mode === "ONLINE" ? "https://meet.google.com/rng-nid-evng" : null,
        startsOn: new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 3, 1)),
        endsOn: new Date(Date.UTC(today.getUTCFullYear() + 1, 4, 31)),
      },
    });
    const mentorId = idOf.get(b.mentor)!;
    await prisma.cohortMentor.createMany({
      data: [{ cohortId, mentorId, role: "PRIMARY" }],
      skipDuplicates: true,
    });
    const members = students.filter((s) => s.batch === key);
    await prisma.cohortMember.createMany({
      data: members.map((s) => ({
        cohortId,
        userId: idOf.get(s.key)!,
        joinedAt: daysAgo(s.persona!.joined),
      })),
      skipDuplicates: true,
    });
    await prisma.mentorAssignment.createMany({
      data: members.map((s) => ({
        id: sid(`mentor-assignment:${s.key}`),
        studentId: idOf.get(s.key)!,
        mentorId,
        assignedById: adminId,
        assignedAt: daysAgo(s.persona!.joined - 1),
      })),
      skipDuplicates: true,
    });

    // Five weeks of classes and attendance; the latest class is left for the mentor.
    const from = new Date(today.getTime() - 35 * DAY);
    const rows: Prisma.ClassSessionCreateManyInput[] = [];
    for (let d = from; d <= new Date(today.getTime() + 7 * DAY); d = new Date(d.getTime() + DAY)) {
      for (const s of b.slots) {
        if (s.day === d.getUTCDay()) {
          rows.push({
            id: sid(`session:${key}:${d.toISOString().slice(0, 10)}:${s.start}`),
            cohortId,
            date: d,
            start: s.start,
            end: s.end,
            mode: b.mode,
          });
        }
      }
    }
    await prisma.classSession.createMany({ data: rows, skipDuplicates: true });
    const past = await prisma.classSession.findMany({
      where: { cohortId, date: { gte: from, lt: today } },
      orderBy: [{ date: "asc" }, { start: "asc" }],
      select: { id: true, date: true },
    });
    const toMark = past.slice(0, -1);
    const topics = [
      "Observation drawing",
      "Colour theory",
      "Perspective",
      "Visual analogies",
      "Memory drawing",
      "Spatial reasoning",
      "Mock test review",
      "Design GK",
    ];
    const records: Prisma.AttendanceRecordCreateManyInput[] = [];
    toMark.forEach((session, i) => {
      for (const s of members) {
        const persona = s.persona!;
        if (session.date.getTime() < daysAgo(persona.joined).getTime()) continue;
        const r = rng(`att:${s.key}:${session.id}`)();
        const recent = session.date.getTime() > NOW - 21 * DAY;
        const rate = persona.dropped && recent ? 0.1 : persona.attendance;
        const status =
          r < rate
            ? r > rate - 0.06
              ? "LATE"
              : "PRESENT"
            : r < rate + 0.05
              ? "EXCUSED"
              : "ABSENT";
        records.push({ sessionId: session.id, userId: idOf.get(s.key)!, status });
      }
      sessions++;
      void i;
    });
    for (const [i, session] of toMark.entries()) {
      await prisma.classSession.update({
        where: { id: session.id },
        data: {
          takenById: mentorId,
          takenAt: new Date(session.date.getTime() + 20 * 3_600_000),
          topic: topics[i % topics.length],
        },
      });
    }
    const { count } = await prisma.attendanceRecord.createMany({
      data: records,
      skipDuplicates: true,
    });
    marks += count;
  }

  // ---- lesson progress (in curriculum order) + lesson XP
  const curriculum = async (title: string) => {
    const id = courseId.get(title);
    if (!id) return [] as { id: string; xpReward: number }[];
    return prisma.lesson.findMany({
      where: {
        status: "PUBLISHED",
        deletedAt: null,
        module: { topic: { subject: { courseId: id } } },
      },
      orderBy: [
        { module: { topic: { subject: { position: "asc" } } } },
        { module: { topic: { position: "asc" } } },
        { module: { position: "asc" } },
        { position: "asc" },
      ],
      select: { id: true, xpReward: true },
    });
  };
  const lessonsOf = new Map<string, { id: string; xpReward: number }[]>();
  for (const title of new Set(["NID UG | UCEED", ...Object.values(BATCHES).map((b) => b.course)])) {
    lessonsOf.set(title, await curriculum(title));
  }
  const progress: Prisma.LessonProgressCreateManyInput[] = [];
  const xp: Prisma.XpEventCreateManyInput[] = [];
  for (const s of students) {
    const persona = s.persona!;
    const userId = idOf.get(s.key)!;
    const titles = new Set(["NID UG | UCEED", BATCHES[s.batch!].course]);
    for (const title of titles) {
      const lessons = lessonsOf.get(title) ?? [];
      const cId = courseId.get(title);
      if (!cId || lessons.length === 0) continue;
      const r = rng(`progress:${s.key}:${title}`);
      const share = clamp(persona.progress + (r() - 0.5) * 0.12, 0.04, 1);
      const viewed = Math.max(1, Math.round(lessons.length * share));
      const start = daysAgo(persona.joined - 1).getTime();
      const end = persona.dropped ? NOW - 22 * DAY : NOW - 2 * 3_600_000;
      const step = (end - start) / (viewed + 1);
      for (let i = 0; i < viewed; i++) {
        const lesson = lessons[i]!;
        const firstViewedAt = new Date(start + step * (i + 0.5 + r() * 0.5));
        const lastViewedAt = new Date(firstViewedAt.getTime() + (8 + r() * 35) * MINUTE);
        const completed = i < viewed - 1 || r() < 0.6;
        progress.push({
          id: sid(`progress:${s.key}:${lesson.id}`),
          userId,
          lessonId: lesson.id,
          courseId: cId,
          firstViewedAt,
          lastViewedAt,
          completedAt: completed ? lastViewedAt : null,
          createdAt: firstViewedAt,
        });
        if (completed && lesson.xpReward > 0) {
          xp.push({
            userId,
            amount: lesson.xpReward,
            reason: "LESSON_COMPLETED",
            sourceType: "Lesson",
            sourceId: lesson.id,
            createdAt: lastViewedAt,
          });
        }
      }
    }
  }
  await prisma.lessonProgress.createMany({ data: progress, skipDuplicates: true });

  // ---- quiz attempts on auto-marked quizzes of their courses
  const quizzes = await prisma.quiz.findMany({
    where: {
      status: "PUBLISHED",
      deletedAt: null,
      subject: { courseId: { in: [...courseId.values()] } },
    },
    include: {
      subject: { select: { courseId: true } },
      quizQuestions: {
        orderBy: { position: "asc" },
        include: { question: { include: { options: { orderBy: { position: "asc" } } } } },
      },
    },
  });
  const usable = quizzes.filter(
    (q) =>
      q.quizQuestions.length >= 3 &&
      q.quizQuestions.length <= 40 &&
      q.quizQuestions.every((qq) => SEED_QUIZ_TYPES.has(qq.question.type)),
  );
  const attempts: Prisma.QuizAttemptCreateManyInput[] = [];
  const answers: Prisma.QuizAttemptAnswerCreateManyInput[] = [];
  for (const s of students) {
    const persona = s.persona!;
    const userId = idOf.get(s.key)!;
    const mine = new Set(
      [...new Set(["NID UG | UCEED", BATCHES[s.batch!].course])].map((t) => courseId.get(t)),
    );
    const r = rng(`quizzes:${s.key}`);
    for (const quiz of usable) {
      if (!mine.has(quiz.subject?.courseId)) continue;
      // Diligent students take most tests; new joiners only a couple.
      const takeChance = persona.joined < 15 ? 0.25 : 0.3 + persona.progress * 0.65;
      if (r() > takeChance) continue;
      const tries = r() < 0.25 + persona.skill * 0.2 ? 2 : 1;
      const totalMarks = quiz.quizQuestions.reduce((n, qq) => n + Number(qq.marks), 0);
      const negPerWrong = quiz.negativeMarkingEnabled ? Number(quiz.negativeMarksPerWrong) : 0;
      for (let n = 0; n < tries; n++) {
        const attemptId = sid(`attempt:${s.key}:${quiz.id}:${n}`);
        const windowStart = daysAgo(persona.joined - 1).getTime();
        const windowEnd = persona.dropped ? NOW - 22 * DAY : NOW - 3 * 3_600_000;
        const startedAt = new Date(
          windowStart + (windowEnd - windowStart) * ((n + r()) / (tries + 0.2)),
        );
        const skill = clamp(persona.skill + n * 0.08 + (r() - 0.5) * 0.1, 0.1, 0.98);
        const minutes = quiz.timeLimitMinutes ?? 20;
        const duration = Math.round(minutes * (0.45 + r() * 0.5) * MINUTE);
        const submittedAt = new Date(startedAt.getTime() + duration);
        let obtained = 0;
        let correctCount = 0;
        let wrongCount = 0;
        let unansweredCount = 0;
        quiz.quizQuestions.forEach((qq, qi) => {
          const q = qq.question;
          const marks = Number(qq.marks);
          const correctIds = q.options.filter((o) => o.isCorrect).map((o) => o.id);
          const wrongIds = q.options.filter((o) => !o.isCorrect).map((o) => o.id);
          let selected: string[] = [];
          if (r() > 0.06 && correctIds.length > 0) {
            const p = clamp(
              skill + (q.difficulty === "EASY" ? 0.12 : q.difficulty === "HARD" ? -0.15 : 0),
              0.05,
              0.98,
            );
            if (r() < p) selected = correctIds;
            else if (wrongIds.length > 0) selected = [wrongIds[Math.floor(r() * wrongIds.length)]!];
            else selected = correctIds;
          }
          const answered = selected.length > 0;
          const isCorrect = answered
            ? selected.length === correctIds.length &&
              selected.every((id) => correctIds.includes(id))
            : null;
          const awarded = !answered ? 0 : isCorrect ? marks : -(marks * negPerWrong);
          if (!answered) unansweredCount++;
          else if (isCorrect) correctCount++;
          else wrongCount++;
          obtained += awarded;
          answers.push({
            id: sid(`answer:${attemptId}:${q.id}`),
            attemptId,
            questionId: q.id,
            selectedOptionIds: selected,
            isCorrect,
            marksAwarded: awarded,
            answeredAt: answered
              ? new Date(startedAt.getTime() + ((qi + 1) / quiz.quizQuestions.length) * duration)
              : null,
            createdAt: startedAt,
          });
        });
        const obtainedMarks = round2(Math.max(obtained, 0));
        const percentage = totalMarks > 0 ? round2((obtainedMarks / totalMarks) * 100) : 0;
        attempts.push({
          id: attemptId,
          quizId: quiz.id,
          userId,
          status: "SUBMITTED",
          questionSnapshot: quiz.quizQuestions.map((qq, position) => ({
            questionId: qq.questionId,
            sectionId: qq.sectionId,
            marks: Number(qq.marks),
            position,
          })),
          optionOrder: Object.fromEntries(
            quiz.quizQuestions.map((qq) => [qq.questionId, qq.question.options.map((o) => o.id)]),
          ),
          passingScorePercent: quiz.passingScorePercent,
          negativeMarkingEnabled: quiz.negativeMarkingEnabled,
          negativeMarksPerWrong: quiz.negativeMarksPerWrong,
          totalMarks,
          startedAt,
          expiresAt: quiz.timeLimitMinutes
            ? new Date(startedAt.getTime() + quiz.timeLimitMinutes * MINUTE)
            : null,
          submittedAt,
          obtainedMarks,
          percentage,
          passed: percentage >= Number(quiz.passingScorePercent),
          correctCount,
          wrongCount,
          unansweredCount,
          createdAt: startedAt,
        });
        if (n === 0 && quiz.xpReward > 0) {
          xp.push({
            userId,
            amount: quiz.xpReward,
            reason: "QUIZ_COMPLETED",
            sourceType: "Quiz",
            sourceId: quiz.id,
            createdAt: submittedAt,
          });
        }
      }
    }
  }
  await prisma.quizAttempt.createMany({ data: attempts, skipDuplicates: true });
  await prisma.quizAttemptAnswer.createMany({ data: answers, skipDuplicates: true });

  // ---- daily quiz habit
  const dailies = await prisma.dailyQuiz.findMany({
    where: { scope: "", date: { gte: new Date(today.getTime() - 20 * DAY), lte: today } },
    select: { id: true, date: true, questionIds: true },
  });
  const daily: Prisma.DailyQuizAttemptCreateManyInput[] = [];
  for (const s of students) {
    const persona = s.persona!;
    const userId = idOf.get(s.key)!;
    for (const d of dailies) {
      if (d.date.getTime() < daysAgo(persona.joined).getTime()) continue;
      const r = rng(`daily:${s.key}:${d.id}`);
      const recent = d.date.getTime() > NOW - 21 * DAY;
      const habit = persona.dropped && recent ? 0.05 : persona.daily;
      if (r() > habit) continue;
      const count = (d.questionIds as string[]).length || 5;
      const correct = clamp(Math.round(count * (persona.skill + (r() - 0.5) * 0.3)), 0, count);
      const totalMs = Math.round((25 + r() * 70) * 1000);
      const startedAt = new Date(d.date.getTime() - 330 * MINUTE + (17 * 60 + r() * 300) * MINUTE);
      daily.push({
        id: sid(`daily:${s.key}:${d.id}`),
        dailyQuizId: d.id,
        userId,
        startedAt,
        finishedAt: new Date(startedAt.getTime() + totalMs),
        correctCount: correct,
        totalMs,
      });
      if (correct > 0) {
        xp.push({
          userId,
          amount: correct * 3,
          reason: "DAILY_QUIZ",
          sourceType: "DailyQuiz",
          sourceId: d.id,
          createdAt: new Date(startedAt.getTime() + totalMs),
        });
      }
    }
  }
  await prisma.dailyQuizAttempt.createMany({ data: daily, skipDuplicates: true });
  await prisma.xpEvent.createMany({ data: xp, skipDuplicates: true });

  const ops = await seedCentreOps(prisma, idOf);
  const fees = await seedFees(prisma, idOf);
  const ptm = await seedPtm(prisma, idOf);
  const parents = await seedParents(prisma, idOf, roleIdByName, passwordHash);
  const online = await seedOnlineFees(prisma, idOf);
  const texts = await seedMessaging(prisma);
  const gst = await seedGst(prisma);
  const family = await seedFamilyMessages(prisma, idOf);
  const invite = await seedParentInvite(prisma, idOf);

  return (
    `${INSTITUTE_NAME}: ${PEOPLE.length} people (1 admin, 2 coordinators, 4 mentors, ${students.length} students), ` +
    `4 batches, ${sessions} classes / ${marks} new attendance marks, ${progress.length} lesson-progress rows, ` +
    `${attempts.length} quiz attempts, ${daily.length} daily-quiz plays, ${ops}, ${fees}, ${ptm}, ${parents}, ${online}, ${texts}, ${gst}, ${family}, ${invite}`
  );
}

// ------------------------------------------------------- coordinator tools

/** Enquiries, leave requests and notices for the coordinators (phase 4). */
async function seedCentreOps(prisma: PrismaClient, idOf: Map<string, string>): Promise<string> {
  const day = (n: number) => new Date(todayIndia().getTime() + n * DAY);
  const at = (n: number, hour = 11) => new Date(day(n).getTime() + (hour * 60 - 330) * MINUTE);
  type E = [
    string,
    string,
    string,
    string,
    string,
    number,
    string,
    string,
    number | null,
    string | null,
    string | null,
  ];
  const rows: E[] = [
    [
      "pune-1",
      PUNE,
      "Rhea Desai",
      "+91 98220 11201",
      "NID 2027",
      2027,
      "WEBSITE",
      "NEW",
      0,
      "rohan.deshpande",
      "Saw the website; wants the weekend batch.",
    ],
    [
      "pune-2",
      PUNE,
      "Kabir Sawant",
      "+91 98220 11202",
      "NIFT 2027",
      2027,
      "WALK_IN",
      "CONTACTED",
      1,
      "rohan.deshpande",
      "Parents visiting on Saturday.",
    ],
    [
      "pune-3",
      PUNE,
      "Mira Chitale",
      "+91 98220 11203",
      "UCEED 2028",
      2028,
      "REFERRAL",
      "VISITED",
      -1,
      "rohan.deshpande",
      "Referred by Aarav Shah. Took the demo class.",
    ],
    [
      "pune-4",
      PUNE,
      "Aditya Lele",
      "+91 98220 11204",
      "NID 2027",
      2027,
      "PHONE",
      "NEW",
      -2,
      null,
      "Called about fees.",
    ],
    [
      "pune-5",
      PUNE,
      "Sara Pinto",
      "+91 98220 11205",
      "NIFT 2027",
      2027,
      "SOCIAL",
      "CONTACTED",
      3,
      "kabir.mehta",
      "Came from an Instagram ad.",
    ],
    [
      "pune-6",
      PUNE,
      "Nikhil Bapat",
      "+91 98220 11206",
      "NID 2027",
      2027,
      "WEBSITE",
      "LOST",
      null,
      "rohan.deshpande",
      "Joined another institute.",
    ],
    [
      "nashik-1",
      NASHIK,
      "Pooja Ahire",
      "+91 97300 22301",
      "UCEED 2027",
      2027,
      "WEBSITE",
      "NEW",
      0,
      "sneha.patil",
      "Wants online classes.",
    ],
    [
      "nashik-2",
      NASHIK,
      "Harsh Deore",
      "+91 97300 22302",
      "NID 2027",
      2027,
      "WALK_IN",
      "VISITED",
      2,
      "sneha.patil",
      "Will decide after the board exams.",
    ],
    [
      "nashik-3",
      NASHIK,
      "Tanvi Kale",
      "+91 97300 22303",
      "NIFT 2028",
      2028,
      "PHONE",
      "CONTACTED",
      -1,
      null,
      null,
    ],
  ];
  const enquiries: Prisma.AdmissionEnquiryCreateManyInput[] = rows.map(
    ([key, inst, name, phone, interest, year, source, status, follow, who, notes], i) => ({
      id: sid(`enquiry:${key}`),
      instituteId: inst,
      name,
      phone,
      interest,
      examYear: year,
      source,
      status,
      followUpAt: follow === null ? null : at(follow),
      assignedToId: who ? (idOf.get(who) ?? null) : null,
      notes,
      createdAt: at(-3 - (i % 6)),
    }),
  );
  await prisma.admissionEnquiry.createMany({ data: enquiries, skipDuplicates: true });

  type L = [
    string,
    string,
    string,
    string,
    number,
    number,
    string,
    "PENDING" | "APPROVED" | "REJECTED",
  ];
  const leaveRows: L[] = [
    ["kavya-sick", "kavya.menon", PUNE, "SICK", 1, 2, "Fever, the doctor advised rest.", "PENDING"],
    ["ishaan-exam", "ishaan.rao", PUNE, "EXAM", 4, 6, "School pre-board exams.", "PENDING"],
    ["om-family", "om.shinde", NASHIK, "FAMILY", 3, 3, "A cousin's wedding.", "PENDING"],
    ["vikram-sick", "vikram.joshi", NASHIK, "SICK", 2, 2, "Dental surgery.", "PENDING"],
    ["diya-travel", "diya.nair", PUNE, "TRAVEL", -9, -8, "Family trip to Kochi.", "APPROVED"],
    ["arjun-other", "arjun.bhat", PUNE, "OTHER", -12, -6, "Not feeling like coming.", "REJECTED"],
  ];
  const leave: Prisma.LeaveRequestCreateManyInput[] = leaveRows.map(
    ([key, who, inst, type, from, to, reason, status]) => ({
      id: sid(`leave:${key}`),
      userId: idOf.get(who)!,
      instituteId: inst,
      type,
      fromDate: day(from),
      toDate: day(to),
      reason,
      status,
      ...(status === "PENDING"
        ? {}
        : {
            decidedById: idOf.get(inst === PUNE ? "rohan.deshpande" : "sneha.patil")!,
            decidedAt: at(from - 1),
            decisionNote: status === "REJECTED" ? "Please talk to your mentor first." : null,
          }),
      createdAt: at(from - 2),
    }),
  );
  await prisma.leaveRequest.createMany({ data: leave, skipDuplicates: true });

  const notices: Prisma.CentreNoticeCreateManyInput[] = [
    {
      id: sid("notice:diwali"),
      instituteId: PUNE,
      title: "Centre closed for Diwali",
      body: "The Pune centre is closed from Thursday to Sunday. Classes resume on Monday. Happy Diwali!",
      audience: { kind: "centre", includeStaff: true },
      audienceLabel: "Everyone at Pune – Deccan Gymkhana",
      recipientCount: 15,
      sentById: idOf.get("rohan.deshpande")!,
      createdAt: at(-20),
    },
    {
      id: sid("notice:mock"),
      instituteId: NASHIK,
      title: "Full-length mock test this Sunday",
      body: "Bring your own pencils, colours and an A3 sheet. Reporting time 9:30 am.",
      audience: { kind: "centre" },
      audienceLabel: "All students at Nashik – College Road",
      recipientCount: 8,
      sentById: idOf.get("sneha.patil")!,
      createdAt: at(-4),
    },
  ];
  await prisma.centreNotice.createMany({ data: notices, skipDuplicates: true });
  return `${enquiries.length} enquiries, ${leave.length} leave requests, ${notices.length} notices`;
}

// ------------------------------------------------------------- fees (phase 5)

const FEE_PLANS = {
  nid: {
    name: "NID 2027 – Classroom",
    description: "Weekend or evening classroom programme for NID DAT 2027",
    instituteId: null as string | null,
    items: [
      { label: "Tuition", amount: 48000 },
      { label: "Study material", amount: 6000 },
      { label: "Registration", amount: 2000 },
    ],
    instalments: [
      { label: "On admission", amount: 20000, dueAfterDays: 0 },
      { label: "Second instalment", amount: 18000, dueAfterDays: 60 },
      { label: "Third instalment", amount: 18000, dueAfterDays: 120 },
    ],
  },
  nift: {
    name: "NIFT 2027 – Evening",
    description: "Evening programme for NIFT 2027",
    instituteId: null as string | null,
    items: [
      { label: "Tuition", amount: 42000 },
      { label: "Study material", amount: 5000 },
      { label: "Registration", amount: 2000 },
    ],
    instalments: [
      { label: "On admission", amount: 19000, dueAfterDays: 0 },
      { label: "Second instalment", amount: 15000, dueAfterDays: 45 },
      { label: "Third instalment", amount: 15000, dueAfterDays: 90 },
    ],
  },
  uceed: {
    name: "UCEED 2027 – Nashik weekend",
    description: "Weekend programme for UCEED 2027 at the Nashik centre",
    instituteId: NASHIK as string | null,
    items: [
      { label: "Tuition", amount: 38000 },
      { label: "Study material", amount: 4000 },
    ],
    instalments: [
      { label: "On admission", amount: 22000, dueAfterDays: 0 },
      { label: "Second instalment", amount: 20000, dueAfterDays: 75 },
    ],
  },
  online: {
    name: "Online foundation (self-paced)",
    description: "Recorded lessons and quizzes, paid once",
    instituteId: null as string | null,
    items: [{ label: "Course fee", amount: 18000 }],
    instalments: [{ label: "Full fee", amount: 18000, dueAfterDays: 0 }],
  },
};

const PLAN_OF_BATCH: Record<BatchKey, keyof typeof FEE_PLANS> = {
  "pune-nid": "nid",
  "pune-nift": "nift",
  "nashik-uceed": "uceed",
  "nashik-nid": "nid",
};

/** Indian financial year of a date: "26-27". */
function feeYear(d: Date): string {
  const y = d.getUTCFullYear();
  const start = d.getUTCMonth() >= 3 ? y : y - 1;
  return `${String(start % 100).padStart(2, "0")}-${String((start + 1) % 100).padStart(2, "0")}`;
}

/**
 * Fee plans, custom fields, an account per student and payments that fit
 * their persona: toppers paid in full, steady students on time, others late
 * or overdue; one bounced cheque (voided).
 */
async function seedFees(prisma: PrismaClient, idOf: Map<string, string>): Promise<string> {
  const today = todayIndia();
  const plus = (d: Date, n: number) => new Date(d.getTime() + n * DAY);
  const coordOf = (inst: string | null) =>
    idOf.get(inst === NASHIK ? "sneha.patil" : "rohan.deshpande")!;

  for (const [key, p] of Object.entries(FEE_PLANS)) {
    await prisma.feePlan.upsert({
      where: { id: sid(`feeplan:${key}`) },
      update: {},
      create: {
        id: sid(`feeplan:${key}`),
        name: p.name,
        description: p.description,
        instituteId: p.instituteId,
        items: p.items,
        instalments: p.instalments,
      },
    });
  }

  const fields: Prisma.FeeCustomFieldCreateManyInput[] = [
    {
      id: sid("feefield:form"),
      appliesTo: "ACCOUNT",
      key: "admission_form_no",
      label: "Admission form no.",
      type: "TEXT",
      required: true,
      onReceipt: true,
      sortOrder: 0,
    },
    {
      id: sid("feefield:scholarship"),
      appliesTo: "ACCOUNT",
      key: "scholarship",
      label: "Scholarship",
      type: "SELECT",
      options: ["None", "Merit", "Sibling", "Staff ward"],
      sortOrder: 1,
    },
    {
      id: sid("feefield:paidby"),
      appliesTo: "PAYMENT",
      key: "paid_by",
      label: "Paid by",
      type: "SELECT",
      options: ["Student", "Parent", "Guardian"],
      onReceipt: true,
      sortOrder: 0,
    },
    {
      id: sid("feefield:bank"),
      appliesTo: "PAYMENT",
      key: "bank_or_app",
      label: "Bank / UPI app",
      type: "TEXT",
      sortOrder: 1,
    },
  ];
  await prisma.feeCustomField.createMany({ data: fields, skipDuplicates: true });
  await prisma.feeSettings.upsert({
    where: { clientId: DEMO_CLIENT_ID },
    update: {},
    create: {
      clientId: DEMO_CLIENT_ID,
      receiptNote:
        "Fees once paid are not refundable or transferable. Cheques are subject to realisation.",
    },
  });

  const institutes = new Map(
    (
      await prisma.institute.findMany({
        where: { clientId: DEMO_CLIENT_ID },
        select: { id: true, code: true },
      })
    ).map((i) => [i.id, i.code.toUpperCase()]),
  );

  const accounts: Prisma.StudentFeeCreateManyInput[] = [];
  const instalments: Prisma.FeeInstalmentCreateManyInput[] = [];
  type Pay = Omit<Prisma.FeePaymentCreateManyInput, "receiptNo"> & { paidOn: Date };
  const payments: Pay[] = [];
  const modes = ["UPI", "CASH", "UPI", "CARD", "BANK_TRANSFER", "UPI", "CHEQUE"];
  const apps = ["GPay", "PhonePe", "Paytm", "HDFC Bank", "SBI", "ICICI Bank"];

  const students = PEOPLE.filter((p) => p.role === "STUDENT" && p.batch && p.persona);
  students.forEach((p, n) => {
    const studentId = idOf.get(p.key)!;
    const inst = p.instituteId ?? PUNE;
    const planKey = PLAN_OF_BATCH[p.batch!];
    const plan = FEE_PLANS[planKey];
    const persona = p.persona!.label;
    const accountId = sid(`fee:${p.key}`);
    const start = plus(today, -p.persona!.joined);
    const gross = plan.items.reduce((s, i) => s + i.amount, 0);
    const discount = persona === "topper" ? 5000 : n % 7 === 3 ? 3000 : 0;
    const scholarship = persona === "topper" ? "Merit" : discount ? "Sibling" : "None";
    // The discount comes off the last instalment.
    const sched = plan.instalments.map((x, i, all) => ({
      label: x.label,
      amount: i === all.length - 1 ? x.amount - discount : x.amount,
      due: plus(start, x.dueAfterDays),
    }));
    accounts.push({
      id: accountId,
      instituteId: inst,
      studentId,
      planId: sid(`feeplan:${planKey}`),
      cohortId: sid(`batch:${p.batch}`),
      title: plan.name,
      items: plan.items,
      gross,
      discount,
      discountReason: discount
        ? persona === "topper"
          ? "Merit scholarship"
          : "Sibling concession"
        : null,
      startDate: start,
      customFields: {
        admission_form_no: `VDS/${inst === NASHIK ? "NSK" : "PUN"}/2026/${String(101 + n).padStart(4, "0")}`,
        scholarship,
      },
      createdById: coordOf(inst),
      createdAt: start,
    });
    sched.forEach((x, i) =>
      instalments.push({
        id: sid(`fee:${p.key}:${i + 1}`),
        studentFeeId: accountId,
        seq: i + 1,
        label: x.label,
        amount: x.amount,
        dueDate: x.due,
        lastRemindedAt: x.due < today && persona !== "steady" ? plus(today, -2 - (n % 4)) : null,
      }),
    );

    const pay = (k: string, amount: number, on: Date, i: number, extra: Partial<Pay> = {}) => {
      const mode = modes[(n + i) % modes.length]!;
      payments.push({
        id: sid(`feepay:${p.key}:${k}`),
        instituteId: inst,
        studentFeeId: accountId,
        studentId,
        amount,
        mode,
        reference:
          mode === "CHEQUE"
            ? `${400100 + n * 7 + i}`
            : mode === "CASH"
              ? null
              : `TXN${hash(p.key + k) % 100000000}`,
        paidOn: on > today ? today : on,
        customFields: {
          paid_by: (n + i) % 3 === 0 ? "Student" : "Parent",
          ...(mode === "CASH" ? {} : { bank_or_app: apps[(n + i) % apps.length] }),
        },
        recordedById: i === 0 && n % 5 === 0 ? idOf.get("meera.kulkarni")! : coordOf(inst),
        createdAt: new Date(
          (on > today ? today : on).getTime() + (10 * 60 + (n % 6) * 25 - 330) * MINUTE,
        ),
        ...extra,
      });
    };
    const dueSoFar = sched.filter((x) => x.due <= today);
    if (persona === "topper") {
      pay("full", gross - discount, start, 0);
    } else if (persona === "steady") {
      dueSoFar.forEach((x, i) => pay(`i${i + 1}`, x.amount, plus(x.due, i ? 2 : 0), i));
    } else if (persona === "average") {
      // Late with the latest instalment, and only half of it.
      dueSoFar.forEach((x, i) => {
        const last = i === dueSoFar.length - 1 && i > 0;
        pay(
          `i${i + 1}`,
          last ? Math.round(x.amount / 2 / 1000) * 1000 : x.amount,
          plus(x.due, last ? 6 : 1),
          i,
        );
      });
    } else if (persona === "struggling") {
      // Paid on admission; the next one is overdue. One tried a cheque that bounced.
      pay("i1", sched[0]!.amount, start, 0);
      if (p.key === "kavya.menon" && sched[1] && sched[1].due <= today) {
        pay("bounced", sched[1].amount, plus(sched[1].due, 1), 6, {
          mode: "CHEQUE",
          reference: "400417",
          status: "VOID",
          voidedById: idOf.get("meera.kulkarni")!,
          voidedAt: plus(sched[1].due, 5),
          voidReason: "Cheque returned unpaid by the bank",
        });
      }
    } else if (persona === "at risk") {
      pay("i1", 10000, start, 0);
    } else {
      // New joiners: paid on admission.
      pay("i1", sched[0]!.amount, start, 0);
    }
  });

  // Receipt numbers per centre and financial year, in the order paid.
  payments.sort(
    (a, b) => a.paidOn.getTime() - b.paidOn.getTime() || String(a.id).localeCompare(String(b.id)),
  );
  const last = new Map<string, number>();
  const withNo: Prisma.FeePaymentCreateManyInput[] = payments.map((x) => {
    const year = feeYear(x.paidOn);
    const k = `${x.instituteId}|${year}`;
    const no = (last.get(k) ?? 0) + 1;
    last.set(k, no);
    return {
      ...x,
      receiptNo: `${institutes.get(x.instituteId) ?? "VDS"}/${year}/${String(no).padStart(4, "0")}`,
    };
  });

  await prisma.studentFee.createMany({ data: accounts, skipDuplicates: true });
  await prisma.feeInstalment.createMany({ data: instalments, skipDuplicates: true });
  await prisma.feePayment.createMany({ data: withNo, skipDuplicates: true });
  for (const [k, n] of last) {
    const [instituteId, year] = k.split("|") as [string, string];
    const row = await prisma.feeReceiptCounter.findUnique({
      where: { instituteId_year: { instituteId, year } },
    });
    if (!row) await prisma.feeReceiptCounter.create({ data: { instituteId, year, last: n } });
    else if (row.last < n)
      await prisma.feeReceiptCounter.update({
        where: { instituteId_year: { instituteId, year } },
        data: { last: n },
      });
  }
  return `${Object.keys(FEE_PLANS).length} fee plans, ${accounts.length} fee accounts, ${withNo.length} payments`;
}

// -------------------------------------------------------------- PTM (phase 6)

/**
 * Parent–teacher meetings: an upcoming one in Pune that families are booking,
 * a past one in Nashik with outcomes and notes, and a draft for later.
 */
async function seedPtm(prisma: PrismaClient, idOf: Map<string, string>): Promise<string> {
  const today = todayIndia();
  const IST = 330 * MINUTE;
  const dayPlus = (n: number) => new Date(today.getTime() + n * DAY);
  // The Saturday at least three days away.
  let ahead = 3;
  while (dayPlus(ahead).getUTCDay() !== 6) ahead++;
  const id = (k: string) => idOf.get(k)!;
  const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
  const slotsFor = (date: Date, start: string, end: string, step: number) => {
    const out: { startsAt: Date; endsAt: Date; time: string }[] = [];
    for (let m = minutesOf(start); m + step <= minutesOf(end); m += step) {
      const startsAt = new Date(date.getTime() + m * MINUTE - IST);
      out.push({
        startsAt,
        endsAt: new Date(startsAt.getTime() + step * MINUTE),
        time: `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`,
      });
    }
    return out;
  };

  type Booking = {
    host: string;
    time: string;
    student: string;
    attendees: string;
    agenda?: string;
    byStaff?: string;
    outcome?: "ATTENDED" | "NO_SHOW";
    notes?: string;
    shared?: boolean;
  };
  const events: {
    key: string;
    instituteId: string;
    title: string;
    description: string;
    date: Date;
    start: string;
    end: string;
    step: number;
    location: string;
    status: "DRAFT" | "PUBLISHED";
    batches: BatchKey[];
    hosts: { key: string; room: string }[];
    blocked?: { host: string; time: string }[];
    bookings: Booking[];
  }[] = [
    {
      key: "pune-term1",
      instituteId: PUNE,
      title: "Term 1 parent–teacher meeting",
      description:
        "Meet your child's mentors about progress so far, test scores and the plan to the exam. 15 minutes each.",
      date: dayPlus(ahead),
      start: "16:00",
      end: "18:00",
      step: 15,
      location: "Pune – Deccan Gymkhana centre, 2nd floor",
      status: "PUBLISHED",
      batches: ["pune-nid", "pune-nift"],
      hosts: [
        { key: "ananya.iyer", room: "Room 1" },
        { key: "kabir.mehta", room: "Room 2" },
        { key: "rohan.deshpande", room: "Office" },
      ],
      blocked: [{ host: "rohan.deshpande", time: "17:00" }],
      bookings: [
        {
          host: "ananya.iyer",
          time: "16:00",
          student: "aarav.shah",
          attendees: "Mother and father",
          agenda: "Which colleges to aim for",
        },
        { host: "ananya.iyer", time: "16:15", student: "diya.nair", attendees: "Mother" },
        {
          host: "ananya.iyer",
          time: "16:30",
          student: "kavya.menon",
          attendees: "Father",
          agenda: "Test scores have dropped; what can we do at home?",
        },
        {
          host: "rohan.deshpande",
          time: "16:45",
          student: "kavya.menon",
          attendees: "Father",
          agenda: "Fee instalment and the bounced cheque",
          byStaff: "rohan.deshpande",
        },
        { host: "ananya.iyer", time: "17:00", student: "ishaan.rao", attendees: "Mother" },
        {
          host: "kabir.mehta",
          time: "16:00",
          student: "myra.kapoor",
          attendees: "Mother and father",
        },
        {
          host: "kabir.mehta",
          time: "16:30",
          student: "vihaan.reddy",
          attendees: "Father",
          agenda: "Portfolio for NIFT",
        },
        {
          host: "kabir.mehta",
          time: "16:45",
          student: "neil.kulkarni",
          attendees: "Mother (phoned the office)",
          byStaff: "rohan.deshpande",
        },
      ],
    },
    {
      key: "nashik-monthly",
      instituteId: NASHIK,
      title: "Monthly parent meeting",
      description: "A short check-in with each family.",
      date: dayPlus(-16),
      start: "11:00",
      end: "12:30",
      step: 15,
      location: "Nashik – College Road centre",
      status: "PUBLISHED",
      batches: ["nashik-uceed", "nashik-nid"],
      hosts: [
        { key: "farah.sheikh", room: "Studio" },
        { key: "vikram.joshi", room: "Online (Meet)" },
      ],
      bookings: [
        {
          host: "farah.sheikh",
          time: "11:00",
          student: "reyansh.pawar",
          attendees: "Father",
          outcome: "ATTENDED",
          notes: "Top of the batch. Encouraged him to try past NID papers under time pressure.",
          shared: true,
        },
        {
          host: "farah.sheikh",
          time: "11:15",
          student: "anika.jadhav",
          attendees: "Mother",
          outcome: "ATTENDED",
          notes: "Steady. Needs more practice with colour theory; shared two exercises.",
          shared: true,
        },
        {
          host: "farah.sheikh",
          time: "11:30",
          student: "om.shinde",
          attendees: "Mother and uncle",
          agenda: "He finds the drawing tests hard",
          outcome: "ATTENDED",
          notes:
            "Agreed on 20 minutes of daily sketching, checked every Monday. Parents worried about pace; follow up in two weeks.",
        },
        {
          host: "farah.sheikh",
          time: "11:45",
          student: "riya.chavan",
          attendees: "Father",
          outcome: "ATTENDED",
          notes: "Doing well. Wants to try the online mocks.",
          shared: true,
        },
        {
          host: "vikram.joshi",
          time: "11:00",
          student: "ira.bhosale",
          attendees: "Mother",
          outcome: "ATTENDED",
          notes: "Consistent attendance and work. No concerns.",
          shared: true,
        },
        {
          host: "vikram.joshi",
          time: "11:15",
          student: "aditya.wagh",
          attendees: "Father",
          outcome: "NO_SHOW",
          notes: "Family didn't join. Coordinator to call.",
        },
        {
          host: "vikram.joshi",
          time: "11:30",
          student: "yash.more",
          attendees: "Mother",
          outcome: "ATTENDED",
          notes: "Average scores; agreed to attend the extra Saturday class.",
        },
      ],
    },
    {
      key: "nashik-term2",
      instituteId: NASHIK,
      title: "Term 2 parent–teacher meeting",
      description: "Mock test results and the last stretch before the exam.",
      date: dayPlus(ahead + 21),
      start: "10:30",
      end: "12:30",
      step: 20,
      location: "Nashik – College Road centre",
      status: "DRAFT",
      batches: ["nashik-uceed", "nashik-nid"],
      hosts: [
        { key: "farah.sheikh", room: "Studio" },
        { key: "vikram.joshi", room: "Room 1" },
        { key: "sneha.patil", room: "Office" },
      ],
      bookings: [],
    },
  ];

  let slots = 0;
  let booked = 0;
  for (const e of events) {
    const eventId = sid(`ptm:${e.key}`);
    const exists = await prisma.ptmEvent.findUnique({
      where: { id: eventId },
      select: { id: true },
    });
    if (exists) continue; // keep whatever was changed in the app
    const coordinator = e.instituteId === NASHIK ? "sneha.patil" : "rohan.deshpande";
    await prisma.ptmEvent.create({
      data: {
        id: eventId,
        instituteId: e.instituteId,
        title: e.title,
        description: e.description,
        date: e.date,
        startTime: e.start,
        endTime: e.end,
        slotMinutes: e.step,
        location: e.location,
        status: e.status,
        publishedAt: e.status === "PUBLISHED" ? new Date(e.date.getTime() - 10 * DAY) : null,
        remindedAt: e.date < today ? new Date(e.date.getTime() - DAY) : null,
        createdById: id(coordinator),
      },
    });
    await prisma.ptmEventCohort.createMany({
      data: e.batches.map((b) => ({ eventId, cohortId: sid(`batch:${b}`) })),
      skipDuplicates: true,
    });
    await prisma.ptmEventHost.createMany({
      data: e.hosts.map((h) => ({ eventId, userId: id(h.key), room: h.room })),
      skipDuplicates: true,
    });
    const times = slotsFor(e.date, e.start, e.end, e.step);
    const rows: Prisma.PtmSlotCreateManyInput[] = [];
    for (const h of e.hosts) {
      for (const t of times) {
        const b = e.bookings.find((x) => x.host === h.key && x.time === t.time);
        const blocked = !!e.blocked?.some((x) => x.host === h.key && x.time === t.time);
        rows.push({
          id: sid(`ptm:${e.key}:${h.key}:${t.time}`),
          eventId,
          hostId: id(h.key),
          startsAt: t.startsAt,
          endsAt: t.endsAt,
          blocked,
          ...(b
            ? {
                studentId: id(b.student),
                bookedById: id(b.byStaff ?? b.student),
                bookedAt: new Date(e.date.getTime() - (5 + (b.time.charCodeAt(4) % 4)) * DAY),
                attendees: b.attendees,
                agenda: b.agenda ?? null,
                outcome: b.outcome ?? null,
                notes: b.notes ?? null,
                notesShared: !!b.shared,
                notesAt: b.notes ? t.endsAt : null,
              }
            : {}),
        });
      }
    }
    await prisma.ptmSlot.createMany({ data: rows, skipDuplicates: true });
    slots += rows.length;
    booked += e.bookings.length;
  }
  return `${events.length} PTMs (${slots} slots, ${booked} booked)`;
}

// ---------------------------------------------------------- parents (phase 7)

const MOTHERS = new Set([
  "Lakshmi",
  "Geeta",
  "Anjali",
  "Clara",
  "Shubhangi",
  "Swati",
  "Vaishali",
  "Prajakta",
  "Rupali",
]);

/** The parent login of a student, named from their guardian: "Nilesh Shah" → nilesh.shah@vds.test. */
export const parentEmailOf = (p: Person) =>
  p.guardian ? `${p.guardian.toLowerCase().replace(/\s+/g, ".")}@${PEOPLE_DOMAIN}` : null;

/**
 * A parent login for every student, linked to their child, and one leave
 * request a parent made for their child.
 */
async function seedParents(
  prisma: PrismaClient,
  idOf: Map<string, string>,
  roleIdByName: Map<RoleName, string>,
  passwordHash: string,
): Promise<string> {
  const guardianRole = roleIdByName.get("GUARDIAN")!;
  let made = 0;
  for (const p of PEOPLE.filter((x) => x.role === "STUDENT" && x.guardian)) {
    const email = parentEmailOf(p)!;
    const studentId = idOf.get(p.key)!;
    const [firstName, ...rest] = p.guardian!.split(" ");
    const child = await prisma.user.findUniqueOrThrow({
      where: { id: studentId },
      select: { instituteId: true, guardianPhone: true },
    });
    const parent = await prisma.user.upsert({
      where: { email },
      update: { passwordHash },
      create: {
        id: sid(`parent:${p.key}`),
        email,
        passwordHash,
        firstName,
        lastName: rest.join(" "),
        instituteId: child.instituteId,
        status: "ACTIVE",
        emailVerifiedAt: daysAgo(30),
        phone: child.guardianPhone,
        roles: { create: { roleId: guardianRole } },
      },
      select: { id: true },
    });
    await prisma.guardianLink.upsert({
      where: { guardianId_studentId: { guardianId: parent.id, studentId } },
      update: {},
      create: {
        id: sid(`guardian-link:${p.key}`),
        guardianId: parent.id,
        studentId,
        relation: MOTHERS.has(firstName!) ? "MOTHER" : "FATHER",
        createdById: idOf.get(p.instituteId === NASHIK ? "sneha.patil" : "rohan.deshpande") ?? null,
      },
    });
    made++;
  }

  // Saanvi's father asked for leave for her.
  const saanvi = PEOPLE.find((x) => x.key === "saanvi.gupta")!;
  const father = await prisma.user.findUnique({
    where: { email: parentEmailOf(saanvi)! },
    select: { id: true },
  });
  const day = (n: number) => new Date(todayIndia().getTime() + n * DAY);
  if (father) {
    await prisma.leaveRequest.createMany({
      data: [
        {
          id: sid("leave:saanvi-parent"),
          userId: idOf.get("saanvi.gupta")!,
          instituteId: PUNE,
          type: "FAMILY",
          fromDate: day(8),
          toDate: day(9),
          reason: "Her grandmother's 80th birthday in Nagpur.",
          status: "PENDING",
          requestedById: father.id,
          createdAt: new Date(day(-1).getTime() + 18 * 60 * MINUTE),
        },
      ],
      skipDuplicates: true,
    });
  }
  return `${made} parent logins`;
}

// ---------------------------------------------------- online fee payment

/**
 * Practice-mode online payment for VDS (phase 8, ADR-0031), so students and
 * parents can try paying without a Razorpay account, plus two payments that
 * didn't finish for the staff list. Left alone once real keys are saved.
 */
async function seedOnlineFees(prisma: PrismaClient, idOf: Map<string, string>): Promise<string> {
  const settings = await prisma.feeSettings.findUnique({ where: { clientId: DEMO_CLIENT_ID } });
  if (settings?.razorpayKeyId) return "online payment already set up";
  await prisma.feeSettings.update({
    where: { clientId: DEMO_CLIENT_ID },
    data: { onlineProvider: "TEST", onlineAnyAmount: true },
  });

  const unfinished = [
    // Kavya's father started paying her overdue fee yesterday and closed the window.
    { key: "kavya.menon", by: "parent", amount: 15000, hoursAgo: 20, failed: null },
    // Aarav's UPI payment was declined by his bank.
    {
      key: "aarav.shah",
      by: "student",
      amount: 10000,
      hoursAgo: 52,
      failed: "Payment declined by the bank",
    },
  ] as const;
  let made = 0;
  for (const u of unfinished) {
    const studentId = idOf.get(u.key);
    const account = await prisma.studentFee.findUnique({ where: { id: sid(`fee:${u.key}`) } });
    if (!studentId || !account) continue;
    const payerId = u.by === "parent" ? sid(`parent:${u.key}`) : studentId;
    await prisma.feeOnlinePayment.createMany({
      data: [
        {
          id: sid(`fee-online:${u.key}`),
          clientId: DEMO_CLIENT_ID,
          instituteId: account.instituteId,
          studentFeeId: account.id,
          studentId,
          payerId,
          amount: u.amount,
          provider: "TEST",
          gatewayOrderId: `test_order_seed_${u.key.replace(".", "_")}`,
          status: u.failed ? "FAILED" : "CREATED",
          failureReason: u.failed,
          createdAt: new Date(Date.now() - u.hoursAgo * 60 * MINUTE),
        },
      ],
      skipDuplicates: true,
    });
    made++;
  }
  return `online payment in practice mode, ${made} unfinished online payments`;
}

// ------------------------------------------------------------ text messages

/**
 * SMS for VDS (phase 9, ADR-0032): parents hear about absences, fees,
 * meetings and leave by text; students get fee reminders. Without Twilio
 * keys the texts are written to the API log. Left alone once changed.
 */
async function seedMessaging(prisma: PrismaClient): Promise<string> {
  await prisma.messagingSettings.upsert({
    where: { clientId: DEMO_CLIENT_ID },
    update: {},
    create: {
      clientId: DEMO_CLIENT_ID,
      channel: "SMS",
      parentTopics: [
        "absence",
        "fee_reminders",
        "fee_receipts",
        "meetings",
        "leave",
        "family_replies",
      ],
      studentTopics: ["fee_reminders"],
    },
  });
  return "texts to parents by SMS";
}

// --------------------------------------------------------------------- GST

/**
 * GST for VDS (phase 10, ADR-0033): both centres are registered in
 * Maharashtra (sample GSTINs with valid check characters), and GST is on,
 * so new payments come out as tax invoices. Receipts already issued stay
 * as they were. Left alone once a GSTIN has been set.
 */
async function seedGst(prisma: PrismaClient): Promise<string> {
  const pune = await prisma.institute.findUnique({ where: { id: PUNE }, select: { gstin: true } });
  if (pune?.gstin) return "GST already set up";
  await prisma.institute.update({
    where: { id: PUNE },
    data: { gstin: "27AAACV1234K1ZE", receiptPrefix: "PDG" },
  });
  await prisma.institute.update({
    where: { id: NASHIK },
    data: { gstin: "27AAACV1234K2ZD", receiptPrefix: "NCR" },
  });
  await prisma.feeSettings.update({
    where: { clientId: DEMO_CLIENT_ID },
    data: { gstEnabled: true, gstRate: 18, gstLegalName: "Vijay Design Studio LLP" },
  });
  return "GST on at 18% for both centres";
}

// --------------------------------------------------------- family messages

/**
 * Parents writing to the centre (phase 11, ADR-0034): Kavya's father about
 * her tests (answered, then he wrote back), Arjun's mother about his
 * absence (not yet answered) and a closed one at Nashik.
 */
async function seedFamilyMessages(
  prisma: PrismaClient,
  idOf: Map<string, string>,
): Promise<string> {
  const at = (daysAgo: number, hour: number) =>
    new Date(todayIndia().getTime() - daysAgo * DAY + (hour - 5.5) * 60 * MINUTE);
  const threads = [
    {
      key: "kavya",
      student: "kavya.menon",
      subject: "Her test scores",
      status: "OPEN",
      messages: [
        {
          by: "parent",
          at: at(5, 20),
          body: "Kavya has been upset about her last two tests. She says she runs out of time on the drawing section. Is there anything we can do at home?",
        },
        {
          by: "ananya.iyer",
          at: at(4, 10),
          body: "Thank you for writing. Kavya understands the questions well; it is the timing. I have given her three timed sketch drills a week, 20 minutes each. Please help her keep to the timer at home.",
        },
        {
          by: "parent",
          at: at(4, 21),
          body: "That makes sense. We will set the timer with her. Should she bring the drills to Saturday's class?",
        },
      ],
    },
    {
      key: "arjun",
      student: "arjun.bhat",
      subject: "Arjun has been unwell",
      status: "OPEN",
      messages: [
        {
          by: "parent",
          at: at(1, 19),
          body: "Arjun had typhoid and has missed the last three weeks. The doctor says he can come back from next Monday. How can he catch up on what he missed?",
        },
      ],
    },
    {
      key: "reyansh",
      student: "reyansh.pawar",
      subject: "Portfolio review dates",
      status: "CLOSED",
      messages: [
        {
          by: "parent",
          at: at(12, 18),
          body: "When is the portfolio review for UCEED? We want to plan a family trip around it.",
        },
        {
          by: "farah.sheikh",
          at: at(11, 11),
          body: "The first review is on the 14th and the second on the 28th. Anything outside those dates is fine.",
        },
        { by: "parent", at: at(11, 19), body: "Perfect, thank you!" },
      ],
    },
  ];
  let made = 0;
  for (const t of threads) {
    const studentId = idOf.get(t.student);
    const parentId = sid(`parent:${t.student}`);
    const student = studentId
      ? await prisma.user.findUnique({ where: { id: studentId }, select: { instituteId: true } })
      : null;
    if (!studentId || !student?.instituteId) continue;
    const id = sid(`family-thread:${t.key}`);
    if (await prisma.familyThread.findUnique({ where: { id } })) continue;
    const authorOf = (by: string) => (by === "parent" ? parentId : idOf.get(by)!);
    const last = t.messages[t.messages.length - 1]!;
    await prisma.familyThread.create({
      data: {
        id,
        clientId: DEMO_CLIENT_ID,
        instituteId: student.instituteId,
        studentId,
        parentId,
        subject: t.subject,
        status: t.status,
        lastMessageAt: last.at,
        lastAuthorId: authorOf(last.by),
        closedAt: t.status === "CLOSED" ? last.at : null,
        createdAt: t.messages[0]!.at,
      },
    });
    await prisma.familyMessage.createMany({
      data: t.messages.map((m, i) => ({
        id: sid(`family-message:${t.key}:${i}`),
        clientId: DEMO_CLIENT_ID,
        threadId: id,
        authorId: authorOf(m.by),
        body: m.body,
        createdAt: m.at,
      })),
    });
    // The parent has read everything; staff have read up to their own reply.
    await prisma.familyThreadRead.createMany({
      data: [
        { clientId: DEMO_CLIENT_ID, threadId: id, userId: parentId, lastReadAt: last.at },
        ...t.messages
          .filter((m) => m.by !== "parent")
          .map((m) => ({
            clientId: DEMO_CLIENT_ID,
            threadId: id,
            userId: authorOf(m.by),
            lastReadAt: m.at,
          })),
      ],
      skipDuplicates: true,
    });
    made++;
  }
  return `${made} family conversations`;
}

// ----------------------------------------------------------- parent invites

/** The demo invite code: Navya's father can join with it (phase 12, ADR-0035). */
export const DEMO_PARENT_CODE = "NAVY-A234";

/**
 * A known invite code for Navya Gaikwad (Nashik), so her father can sign up
 * himself at /join. Only its hash is stored, as for every code. Renewed when
 * it has run out.
 */
async function seedParentInvite(prisma: PrismaClient, idOf: Map<string, string>): Promise<string> {
  const studentId = idOf.get("navya.gaikwad");
  if (!studentId) return "no parent invite";
  const codeHash = createHash("sha256")
    .update(`${DEMO_CLIENT_ID}:${DEMO_PARENT_CODE.replace("-", "")}`)
    .digest("hex");
  const existing = await prisma.parentInvite.findUnique({ where: { codeHash } });
  const live =
    existing &&
    !existing.revokedAt &&
    existing.uses < existing.maxUses &&
    existing.expiresAt > new Date();
  if (live) return `parent invite code ${DEMO_PARENT_CODE}`;
  if (existing) await prisma.parentInvite.delete({ where: { codeHash } });
  await prisma.parentInvite.updateMany({
    where: { studentId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  const student = await prisma.user.findUniqueOrThrow({
    where: { id: studentId },
    select: { instituteId: true },
  });
  await prisma.parentInvite.create({
    data: {
      clientId: DEMO_CLIENT_ID,
      instituteId: student.instituteId ?? NASHIK,
      studentId,
      codeHash,
      hint: DEMO_PARENT_CODE.slice(-4),
      expiresAt: new Date(Date.now() + 30 * DAY),
      maxUses: 2,
      // Navya's mother already has a login; one place is left, for her father.
      uses: 1,
      createdById: idOf.get("sneha.patil") ?? null,
    },
  });
  return `parent invite code ${DEMO_PARENT_CODE}`;
}
