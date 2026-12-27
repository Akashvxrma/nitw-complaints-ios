import { Skeleton } from '../../components/Skeleton';
import { AdminGate } from './AdminGate';
import { AdminLayout } from './AdminNav';
import { ContactsPanel } from './ContactsPanel';
import { LoadProblem } from './LoadProblem';
import { useAdminContacts } from './queries';

function Console() {
  const { data, error, refetch } = useAdminContacts();
  return (
    <AdminLayout titleId="contacts-page" title="Contacts" lead="The people a late complaint is passed up to. Residents see only what you have confirmed as a link.">
      {data ? <ContactsPanel contacts={data.contacts} /> : error ? <LoadProblem error={error} retry={() => void refetch()} /> : <Skeleton rows={5} height={110} label="Loading contacts…" />}
    </AdminLayout>
  );
}

export function ContactsPage() {
  return <AdminGate adminOnly><Console /></AdminGate>;
}
