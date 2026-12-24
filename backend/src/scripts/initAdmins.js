import { supabaseAdmin } from '../config/supabase.js';

const ADMINS = [
  {
    role: 'Founder',
    email: process.env.FOUNDER_EMAIL || 'founder@biopulse.tech',
    fullName: process.env.FOUNDER_NAME || 'Sankaralingam MB',
    password: process.env.FOUNDER_PASSWORD || 'ChangeMe123!',
  },
  {
    role: 'Co-Founder',
    email: process.env.COFOUNDER_EMAIL || 'cofounder@biopulse.tech',
    fullName: process.env.COFOUNDER_NAME || 'Sharan M',
    password: process.env.COFOUNDER_PASSWORD || 'ChangeMe123!',
  },
  {
    role: 'CEO',
    email: process.env.CEO_EMAIL || 'ceo@biopulse.tech',
    fullName: process.env.CEO_NAME || 'Mylesh S',
    password: process.env.CEO_PASSWORD || 'ChangeMe123!',
  },
];

async function initAdmins() {
  if (!supabaseAdmin) {
    console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in backend/.env');
    process.exit(1);
  }

  console.log('Initializing BioPulse 3 equal administrators (Founder, Co-Founder, CEO)...');

  for (const admin of ADMINS) {
    const { data: listData, error: listErr } = await supabaseAdmin.auth.admin.listUsers();
    if (listErr) throw listErr;

    let user = listData.users.find((u) => u.email?.toLowerCase() === admin.email.toLowerCase());

    if (!user) {
      const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
        email: admin.email,
        password: admin.password,
        email_confirm: true,
        user_metadata: { full_name: admin.fullName, role: admin.role },
      });
      if (createErr) throw createErr;
      user = created.user;
      console.log(`Created Auth user for ${admin.role}: ${admin.email}`);
    } else {
      console.log(`Found existing Auth user for ${admin.role}: ${admin.email}`);
    }

    const { error: roleErr } = await supabaseAdmin.from('admin_roles').upsert(
      {
        user_id: user.id,
        email: admin.email,
        full_name: admin.fullName,
        role: admin.role,
      },
      { onConflict: 'user_id' }
    );
    if (roleErr) throw roleErr;

    const { error: profErr } = await supabaseAdmin.from('profiles').upsert(
      {
        user_id: user.id,
        full_name: admin.fullName,
        email: admin.email,
        department: 'Operations & Strategy',
        designation: admin.role,
        role: admin.role,
        status: 'approved',
        is_active: true,
      },
      { onConflict: 'user_id' }
    );
    if (profErr) throw profErr;

    console.log(`✓ Synced ${admin.role} (${admin.fullName}) in admin_roles & profiles.`);
  }

  console.log('All 3 equal administrators initialized successfully.');
}

initAdmins().catch((err) => {
  console.error('Failed to initialize admins:', err);
  process.exit(1);
});
