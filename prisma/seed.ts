// Données de démonstration: `npm run db:seed`
// Crée deux cabinets (généraliste et dentiste) avec des comptes de test.
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

const PATIENTS = [
  { firstName: "Fatima", lastName: "BENNANI", sex: "F", birth: "1985-03-12", phone: "0661234567", cin: "BE123456", insurance: "CNSS", city: "Casablanca", allergies: "Pénicilline" },
  { firstName: "Mohamed", lastName: "EL IDRISSI", sex: "M", birth: "1972-11-02", phone: "0677889900", cin: "BK987654", insurance: "CNOPS", city: "Rabat", medicalHistory: "Diabète type 2, HTA" },
  { firstName: "Salma", lastName: "AMRANI", sex: "F", birth: "2016-06-20", phone: "0612345678", insurance: "AMO_TADAMON", city: "Casablanca" },
  { firstName: "Youssef", lastName: "TAZI", sex: "M", birth: "1995-01-30", phone: "0700112233", cin: "BH554433", insurance: "MUTUELLE_PRIVEE", city: "Mohammedia" },
  { firstName: "Khadija", lastName: "OUAZZANI", sex: "F", birth: "1960-09-15", phone: "0655443322", cin: "A112233", insurance: "AUCUNE", city: "Casablanca", medicalHistory: "Asthme" },
] as const;

async function cabinet(opts: { name: string; specialty: "GENERALISTE" | "DENTISTE"; admin: string; email: string; secretary: string; acts: [string, number][] }) {
  const existing = await db.user.findUnique({ where: { email: opts.email } });
  if (existing) {
    console.log(`- ${opts.email} existe déjà, ignoré`);
    return;
  }
  const passwordHash = await bcrypt.hash("demo1234", 10);
  const cab = await db.cabinet.create({
    data: {
      name: opts.name,
      specialty: opts.specialty,
      city: "Casablanca",
      address: "12, Bd Zerktouni",
      phone: "0522 00 00 00",
      footer: "Consultations sur rendez-vous du lundi au samedi.",
      nextPatientNumber: PATIENTS.length + 1,
      users: {
        create: [
          { name: opts.admin, email: opts.email, role: "ADMIN", passwordHash },
          { name: "Nadia (secrétariat)", email: opts.secretary, role: "SECRETAIRE", passwordHash },
        ],
      },
      acts: { create: opts.acts.map(([label, price]) => ({ label, price })) },
    },
    include: { users: true },
  });
  const doctor = cab.users.find((u) => u.role === "ADMIN")!;
  const today = new Date();
  for (const [i, p] of PATIENTS.entries()) {
    const { birth, ...rest } = p;
    const patient = await db.patient.create({
      data: { ...rest, birthDate: new Date(`${birth}T00:00:00Z`), cabinetId: cab.id, fileNumber: i + 1 },
    });
    const start = new Date(today);
    start.setUTCHours(8 + i, 30, 0, 0); // un rendez-vous par heure à partir de 8h30 UTC
    await db.appointment.create({
      data: {
        cabinetId: cab.id,
        patientId: patient.id,
        doctorId: doctor.id,
        start,
        end: new Date(start.getTime() + 20 * 60_000),
        reason: i === 0 ? "Contrôle" : "Consultation",
        status: i === 0 ? "ARRIVE" : "PLANIFIE",
      },
    });
  }
  console.log(`✓ ${opts.name}: ${opts.email} / demo1234 (secrétaire: ${opts.secretary})`);
}

async function main() {
  await cabinet({
    name: "Cabinet Dr. Alaoui",
    specialty: "GENERALISTE",
    admin: "Dr. Youssef Alaoui",
    email: "medecin@demo.ma",
    secretary: "secretaire@demo.ma",
    acts: [["Consultation", 200], ["Consultation à domicile", 400], ["ECG", 150], ["Certificat médical", 100]],
  });
  await cabinet({
    name: "Centre Dentaire Sourire",
    specialty: "DENTISTE",
    admin: "Dr. Imane Chraibi",
    email: "dentiste@demo.ma",
    secretary: "assistante@demo.ma",
    acts: [["Consultation", 200], ["Détartrage", 400], ["Soin carie (composite)", 500], ["Extraction simple", 300], ["Traitement canalaire", 1200], ["Couronne céramo-métallique", 2500]],
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
