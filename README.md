# Campus Ballot: Multi-College Secure Online Voting System

React + Vite + Tailwind client, Node/Express/Mongoose API, MongoDB Atlas, and Python FastAPI (MediaPipe + DeepFace Facenet512) biometric verification service.

## Multi-College Architecture & Roles
1. **Main Admin (`super_admin`)** (`/super-admin`):
   - Reviews and approves/rejects incoming College Admin requests (`/request-admin`).
   - Enforces **strictly one active administrator per college**.
   - Can activate or deactivate college administrators across all registered institutions.
2. **College Admin (`admin`)** (`/admin`):
   - Scoped strictly to their approved college (`collegeName` / `collegeKey`).
   - Can create and manage elections (with election types such as *Student Council*, *Department Representative*, *Class Representative*, *Club / Society*, *Hostel / Cultural*) **only for their own college**.
   - Imports and manages student records (`collegeId`, `name`, `email`, `collegeName`, `department`/branch, `year`, `section`, `phone`) and official ID photos **only for their own college**.
   - Cannot view, edit, or access elections, students, or audit logs of any other college.
3. **Student Voter (`user`)** (`/`):
   - Belongs to a specific college, branch (`department`), `year`, and `section`.
   - Sees **only their own college's published elections**, filterable by **election type** and phase (*Voting open now*, *Coming up*, *Closed*).
   - Completes **Live Face & Blink Liveness Check** + **WebAuthn Passkey Verification** before casting an AES-256-GCM encrypted ballot.

## Run Locally
```bash
# 1. Backend
cd server && cp .env.example .env
npm install
npm run seed:open
npm run dev

# 2. Frontend
cd ../client && cp .env.example .env
npm install && npm run dev

# 3. Python Face & Liveness Service
cd ../face-service
python -m venv venv
# Windows: venv\Scripts\activate | macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
export FACE_API_SECRET=change-me-to-match-server-face-api-secret
uvicorn main:app --host 0.0.0.0 --port 8000
```

### Seeded Development Accounts (Password: `Password@123`)
- **Main Admin**: `superadmin@campusballot.edu`
- **RGUKT Basar Admin**: `admin.basar@rgukt.ac.in`
- **RGUKT Basar Students**: `aarav@rgukt.ac.in`, `diya@rgukt.ac.in`, `kabir@rgukt.ac.in`, `meera@rgukt.ac.in`
- **NIT Warangal Admin**: `admin.nitw@nitw.ac.in`
- **NIT Warangal Students**: `rohan@nitw.ac.in`, `sana@nitw.ac.in`
