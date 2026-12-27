import { AdminGate } from './AdminGate';
import { AdminLayout } from './AdminNav';
import { UsersPanel } from './UsersPanel';

export function RolesPage() {
  return (
    <AdminGate adminOnly>
      <AdminLayout titleId="roles-page" title="Roles" lead="Who works on complaints, and in which hostel.">
        <UsersPanel />
      </AdminLayout>
    </AdminGate>
  );
}
