const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const bcrypt = require("bcryptjs");        // scrambles passwords
const jwt = require("jsonwebtoken");       // login "ticket"
const rateLimit = require("express-rate-limit");

const { MONGODB_URI, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (!MONGODB_URI || !JWT_SECRET || !ADMIN_EMAIL || !ADMIN_PASSWORD)
  throw new Error("Missing values in .env");

const app = express();
app.set("trust proxy", 1);                 // needed on Render
app.use(cors({ origin: process.env.FRONTEND_ORIGIN || false }));
app.use(express.json());
app.use(express.static("docs"));

// ----- Models -----

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const text = { type: String, required: true, trim: true, maxlength: 100 };
const email = { ...text, lowercase: true, match: /^\S+@\S+\.\S+$/ };

const Doctor = mongoose.model("Doctor", new mongoose.Schema({
  name: text,
  specialty: text,
  email: { ...email, unique: true },
  passwordHash: { type: String, required: true, select: false },
  mustChangePassword: { type: Boolean, default: true },
  days: [{ type: String, enum: DAYS }],
  hours: { type: String, default: "", maxlength: 100 },
}));

const Appointment = mongoose.model("Appointment", new mongoose.Schema({
  doctor: { type: mongoose.Schema.Types.ObjectId, ref: "Doctor", required: true },
  patient: text,
  mobile: text,
  email,
  date: text,
  status: { type: String, enum: ["pending", "approved", "declined"], default: "pending" },
}));

// ----- Login -----

const sign = (data) => jwt.sign(data, JWT_SECRET, { expiresIn: "8h" });
const limit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20 });

// Lets only the right role through
const only = (role) => async (req, res, next) => {
  try {
    const user = jwt.verify((req.get("authorization") || "").slice(7), JWT_SECRET);
    if (user.role !== role) throw new Error();
    if (role === "doctor" && !(await Doctor.exists({ _id: user.id }))) throw new Error();
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: "Please log in again" });
  }
};

app.post("/api/admin/login", limit, (req, res) => {
  const { email, password } = req.body || {};
  if (email !== ADMIN_EMAIL || password !== ADMIN_PASSWORD)
    return res.status(401).json({ error: "Wrong email or password" });
  res.json({ token: sign({ role: "admin" }) });
});

app.post("/api/doctor/login", limit, async (req, res) => {
  const { email, password } = req.body || {};
  const doc = await Doctor.findOne({ email: String(email).toLowerCase() })
    .select("+passwordHash");
  if (!doc || !(await bcrypt.compare(String(password), doc.passwordHash)))
    return res.status(401).json({ error: "Wrong email or password" });
  res.json({ token: sign({ role: "doctor", id: doc.id }) });
});

// ----- Admin -----

app.get("/api/admin/doctors", only("admin"), async (req, res) =>
  res.json(await Doctor.find().sort("name")));

app.post("/api/admin/doctors", only("admin"), async (req, res) => {
  const { name, specialty, email, password } = req.body || {};
  if (String(password || "").length < 8)
    return res.status(400).json({ error: "Password needs 8+ characters" });
  const passwordHash = await bcrypt.hash(String(password), 10);
  await Doctor.create({ name, specialty, email, passwordHash });
  res.status(201).json({ ok: true });
});

app.delete("/api/admin/doctors/:id", only("admin"), async (req, res) => {
  await Appointment.deleteMany({ doctor: req.params.id });
  await Doctor.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
});

// ----- Doctor -----

app.get("/api/doctor/me", only("doctor"), async (req, res) =>
  res.json(await Doctor.findById(req.user.id)
    .select("name days hours mustChangePassword")));

app.put("/api/doctor/password", only("doctor"), async (req, res) => {
  const password = String(req.body?.password || "");
  if (password.length < 8)
    return res.status(400).json({ error: "Password needs 8+ characters" });
  await Doctor.findByIdAndUpdate(req.user.id, {
    passwordHash: await bcrypt.hash(password, 10),
    mustChangePassword: false,
  });
  res.json({ ok: true });
});

app.put("/api/doctor/schedule", only("doctor"), async (req, res) => {
  const { days, hours } = req.body || {};
  await Doctor.findByIdAndUpdate(req.user.id, { days, hours }, { runValidators: true });
  res.json({ ok: true });
});

app.get("/api/doctor/appointments", only("doctor"), async (req, res) =>
  res.json(await Appointment.find({ doctor: req.user.id }).sort("date")));

app.put("/api/doctor/appointments/:id", only("doctor"), async (req, res) => {
  await Appointment.findOneAndUpdate(
    { _id: req.params.id, doctor: req.user.id },   // only your own patients
    { status: req.body?.status },
    { runValidators: true });
  res.json({ ok: true });
});

// ----- Public -----

app.get("/api/doctors", async (req, res) =>
  res.json(await Doctor.find({ "days.0": { $exists: true } })
    .select("name specialty days hours").sort("name")));

app.post("/api/appointments", limit, async (req, res) => {
  const { doctor, patient, mobile, email, date } = req.body || {};
  const found = await Doctor.findById(doctor);
  const day = DAYS[new Date(date + "T00:00:00Z").getUTCDay()];
  if (!found || !found.days.includes(day))
    return res.status(400).json({ error: "The doctor is not available on that date" });
  await Appointment.create({ doctor, patient, mobile, email, date });
  res.status(201).json({ ok: true });
});

app.use((err, req, res, next) => res.status(400).json({ error: "Invalid request" }));

mongoose.connect(MONGODB_URI, { dbName: "carver_treatment" }).then(() =>
  app.listen(process.env.PORT || 3000, () => console.log("Server is running")));