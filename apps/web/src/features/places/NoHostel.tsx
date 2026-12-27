import { Link } from '@tanstack/react-router';

/** Shown to an account with no hostel: institute staff, or repair staff nobody has assigned yet. */
export function NoHostel() {
  return (
    <div className="page-state">
      <h1>No hostel yet</h1>
      <p>Your account is not linked to a hostel, so there are no complaints to show. If you work in 1.8K or Mega, ask the admin to add your hostel to your account.</p>
      <Link to="/directory" className="button primary">See who to contact</Link>
    </div>
  );
}
