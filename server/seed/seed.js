import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { connectDB } from '../config/db.js';
import { User } from '../models/User.js';
import { AdminRequest } from '../models/AdminRequest.js';
import { Election } from '../models/Election.js';
import { Candidate } from '../models/Candidate.js';
import { ElectionVoter } from '../models/ElectionVoter.js';
import { Vote } from '../models/Vote.js';
import { normalizeCollegeKey } from '../utils/college.js';

const DEV_PASSWORD = 'Password@123';
if (env.isProd && !process.argv.includes('--force')) {
  console.error('Refusing to seed demo data in production (use --force if you really mean it).');
  process.exit(1);
}
const openNow = process.argv.includes('--open-now');

const people = [
  { name: 'Main Platform Admin', email: 'superadmin@campusballot.edu', collegeId: 'SUPER001', collegeName: 'Campus Ballot HQ', department: 'Platform Governance', year: '-', role: 'super_admin' },
  // College 1: RGUKT Basar
  { name: 'Basar Election Officer', email: 'admin.basar@rgukt.ac.in', collegeId: 'EMP101', collegeName: 'RGUKT Basar', department: 'Administration', year: '-', role: 'admin' },
  { name: 'Aarav Sharma', email: 'aarav@rgukt.ac.in', collegeId: 'B200101', collegeName: 'RGUKT Basar', department: 'CSE', year: '3', section: 'A', role: 'user' },
  { name: 'Diya Reddy', email: 'diya@rgukt.ac.in', collegeId: 'B200102', collegeName: 'RGUKT Basar', department: 'ECE', year: '3', section: 'B', role: 'user' },
  { name: 'Kabir Khan', email: 'kabir@rgukt.ac.in', collegeId: 'B200103', collegeName: 'RGUKT Basar', department: 'CSE', year: '2', section: 'A', role: 'user' },
  { name: 'Meera Nair', email: 'meera@rgukt.ac.in', collegeId: 'B200104', collegeName: 'RGUKT Basar', department: 'MECH', year: '2', section: 'C', role: 'user' },
  // College 2: NIT Warangal
  { name: 'NITW Election Officer', email: 'admin.nitw@nitw.ac.in', collegeId: 'EMP201', collegeName: 'NIT Warangal', department: 'Administration', year: '-', role: 'admin' },
  { name: 'Rohan Gupta', email: 'rohan@nitw.ac.in', collegeId: 'W200101', collegeName: 'NIT Warangal', department: 'CSE', year: '3', section: 'A', role: 'user' },
  { name: 'Sana Iqbal', email: 'sana@nitw.ac.in', collegeId: 'W200102', collegeName: 'NIT Warangal', department: 'EEE', year: '2', section: 'B', role: 'user' },
];

const at = (h, m = 0) => { const d = new Date(); d.setHours(h, m, 0, 0); return d; };
const plusH = (h) => new Date(Date.now() + h * 3600_000);
const windows = openNow
  ? { e1: [plusH(-0.2), plusH(2)], e2: [plusH(3), plusH(5)], e3: [plusH(-0.2), plusH(2)] }
  : { e1: [at(9), at(11)], e2: [at(13), at(15)], e3: [at(9), at(11)] };

async function main() {
  await connectDB();
  const hash = await bcrypt.hash(DEV_PASSWORD, 12);
  const users = {};
  for (const p of people) {
    users[p.email] = (await User.findOne({ email: p.email })) ?? (await User.create({ ...p, password: hash }));
  }

  const basarAdmin = users['admin.basar@rgukt.ac.in'];
  const nitwAdmin = users['admin.nitw@nitw.ac.in'];

  const defs = [
    {
      title: 'RGUKT Student Council President', electionType: 'Student Council', position: 'President', collegeName: 'RGUKT Basar',
      admin: basarAdmin, description: 'Elect the Student Council President for RGUKT Basar.', win: windows.e1,
      candidates: [
        ['aarav@rgukt.ac.in', 'Better labs, 24/7 library access, and campus Wi-Fi upgrades.'],
        ['diya@rgukt.ac.in', 'Transparent student welfare fund and cultural fests.'],
      ],
      voters: ['aarav@rgukt.ac.in', 'diya@rgukt.ac.in', 'kabir@rgukt.ac.in', 'meera@rgukt.ac.in'],
    },
    {
      title: 'CSE Department Representative', electionType: 'Department Representative', position: 'CSE Branch Rep', collegeName: 'RGUKT Basar',
      admin: basarAdmin, description: 'Elect the CSE branch student coordinator.', win: windows.e2,
      candidates: [
        ['aarav@rgukt.ac.in', 'More coding workshops and hackathon sponsorships.'],
        ['kabir@rgukt.ac.in', 'Improved lab equipment and peer mentorship.'],
      ],
      voters: ['aarav@rgukt.ac.in', 'kabir@rgukt.ac.in'],
    },
    {
      title: 'NITW Technical Society Chair', electionType: 'Club / Society', position: 'Chairperson', collegeName: 'NIT Warangal',
      admin: nitwAdmin, description: 'Elect the Chairperson of the NIT Warangal Technical Society.', win: windows.e3,
      candidates: [
        ['rohan@nitw.ac.in', 'Inter-college tech symposium and open-source sprints.'],
        ['sana@nitw.ac.in', 'Industry guest lectures and project funding.'],
      ],
      voters: ['rohan@nitw.ac.in', 'sana@nitw.ac.in'],
    },
  ];

  for (const d of defs) {
    let e = await Election.findOne({ title: d.title, collegeKey: normalizeCollegeKey(d.collegeName) });
    const [start, end] = d.win;
    const fields = {
      title: d.title, electionType: d.electionType, position: d.position, description: d.description,
      collegeName: d.collegeName, collegeKey: normalizeCollegeKey(d.collegeName), createdBy: d.admin._id,
      registrationDeadline: new Date(start.getTime() - 24 * 3600_000), startTime: start, endTime: end, status: 'published',
    };
    if (!e) e = await Election.create(fields);
    else if (!(await Vote.exists({ electionId: e._id }))) { e.set(fields); await e.save(); }

    for (const [email, manifesto] of d.candidates)
      await Candidate.updateOne({ electionId: e._id, userId: users[email]._id }, { $setOnInsert: { manifesto, nominationStatus: 'approved' } }, { upsert: true });
    for (const email of d.voters)
      await ElectionVoter.updateOne({ electionId: e._id, voterId: users[email]._id }, { $setOnInsert: { hasVoted: false } }, { upsert: true });
  }

  // Seed 1 pending admin request for IIIT Hyderabad so Main Admin can test approval immediately
  const pendingEmail = 'dean.elections@iiit.ac.in';
  if (!(await AdminRequest.exists({ email: pendingEmail }))) {
    await AdminRequest.create({
      applicantName: 'Dr. Vikram Rao',
      email: pendingEmail,
      passwordHash: hash,
      adminEmployeeId: 'IIITH-ADM-01',
      collegeName: 'IIIT Hyderabad',
      department: 'Student Affairs',
      designation: 'Faculty Election Coordinator',
      phone: '9876543210',
      reason: 'Setting up annual Students Parliament elections for IIIT Hyderabad.',
      status: 'pending',
    });
  }

  console.log('Multi-College Seed complete (DEVELOPMENT ONLY).');
  console.log(`  Main Admin:        superadmin@campusballot.edu / ${DEV_PASSWORD}`);
  console.log(`  RGUKT Basar Admin: admin.basar@rgukt.ac.in / ${DEV_PASSWORD}`);
  console.log(`  RGUKT Students:    aarav|diya|kabir|meera @rgukt.ac.in / ${DEV_PASSWORD}`);
  console.log(`  NITW Admin:        admin.nitw@nitw.ac.in / ${DEV_PASSWORD}`);
  console.log(`  NITW Students:     rohan|sana @nitw.ac.in / ${DEV_PASSWORD}`);
  await mongoose.disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
