const express = require("express"); // like "using" in C#
const mongoose = require("mongoose");
const cors = require("cors"); // lets your GitHub Pages site call this server // talks to MongoDB

const app = express();
app.use(cors({ origin: process.env.FRONTEND_ORIGIN || false }));
app.use(express.json()); // read JSON sent by the browser
app.use(express.static("docs")); // serve the HTML pages

// ----- Settings -----
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const text = { type: String, required: true, trim: true, maxlength: 100 };

// ----- Database models -----
// A model is like a Java class that is saved to the database
const Doctor = mongoose.model(
  "Doctor",
  new mongoose.Schema({
    name: text,
    specialty: text,
    hours: text,
    days: { type: [{ type: String, enum: DAYS }], required: true },
  }),
);

const Appointment = mongoose.model(
  "Appointment",
  new mongoose.Schema(
    {
      doctor: { type: mongoose.Schema.Types.ObjectId, ref: "Doctor", required: true },
      patient: text,
      mobile: text,
      date: text,
    },
    { timestamps: true },
  ),
);

// ----- Admin check -----
// Only someone with the admin key may pass
function admin(req, res, next) {
  if (req.get("x-admin-key") !== process.env.ADMIN_KEY)
    return res.status(401).json({ error: "Wrong admin key" });
  next();
}

// ----- Doctor routes -----
app.get("/api/doctors", async (req, res) => res.json(await Doctor.find().sort("name")));

app.post("/api/doctors", admin, async (req, res) =>
  res.status(201).json(await Doctor.create(req.body)),
);

app.delete("/api/doctors/:id", admin, async (req, res) => {
  await Doctor.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
});

// ----- Appointment routes -----
app.post("/api/appointments", async (req, res) => {
  const { doctor, patient, mobile, date } = req.body || {};
  const found = await Doctor.findById(doctor);
  const day = DAYS[new Date(date + "T00:00:00Z").getUTCDay()];
  if (!found || !found.days.includes(day))
    return res.status(400).json({ error: "The doctor is not available on that date" });
  await Appointment.create({ doctor, patient, mobile, date });
  res.status(201).json({ ok: true });
});

app.get("/api/appointments", admin, async (req, res) =>
  res.json(await Appointment.find().populate("doctor", "name").sort("date")),
);

// ----- Errors and startup -----
// Runs when any route above fails
app.use((err, req, res, next) => res.status(400).json({ error: "Invalid request" }));

if (!process.env.MONGODB_URI || !process.env.ADMIN_KEY)
  throw new Error("Set MONGODB_URI and ADMIN_KEY in .env");
// dbName keeps this project in its own database
mongoose
  .connect(process.env.MONGODB_URI, { dbName: "carver_treatment" })
  .then(() => app.listen(process.env.PORT || 3000, () => console.log("Server is running")));
