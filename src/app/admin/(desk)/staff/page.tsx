import type { Metadata } from "next";
import { addStaff, changeStaff, inviteAgain } from "@/actions/admin/store";
import { ActionForm } from "@/components/admin/action-form";
import { Badge, Head, Panel } from "@/components/admin/parts";
import { Check, Field, Select } from "@/components/form";
import { formatTime } from "@/lib/dates";
import { ROLE_KEYS, ROLES, type Role } from "@/lib/staff";
import { listStaff } from "@/server/admin/staff";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Staff" };

const RoleSelect = ({ role }: { role?: Role }) => <Select label="Role" name="role" defaultValue={role ?? ""}>{!role && <option value="" disabled>Choose a role</option>}{ROLE_KEYS.map((r) => <option key={r} value={r}>{ROLES[r].label}</option>)}</Select>;

export default async function StaffPage() {
  const me = await needStaff("staff", "/admin/staff");
  const people = await listStaff();
  return (
    <>
      <Head title="Staff" note="Give each person their own login, so the activity list shows who did what." />
      <div className="split">
        <Panel title="People">
          <ul className="rows">
            {people.map((p) => (
              <li key={p.id}>
                <span><b>{p.name}</b>{p.id === me.id && " (you)"}<small>{p.email}</small><small>{p.lastLoginAt ? `Last login ${formatTime(p.lastLoginAt)}` : "Never logged in"}</small></span>
                <Badge tone={p.isActive ? "good" : "off"}>{p.isActive ? ROLES[p.role].label : "No access"}</Badge>
                <details className="more wide" data-close>
                  <summary>Edit</summary>
                  <ActionForm action={changeStaff} check="changeStaff" submit="Save" done="Person saved" tone="line" hidden={{ id: p.id }}>
                    <div className="cols"><Field label="Name" name="name" defaultValue={p.name} maxLength={80} /><RoleSelect role={p.role} /></div>
                    <Check label="Can log in" name="isActive" defaultChecked={p.isActive} hint="Without the tick, this person is logged out at once." />
                  </ActionForm>
                  {p.isActive && <div className="gap-top"><ActionForm action={inviteAgain} submit={p.hasPassword ? "Make a new password link" : "Make a new login link"} tone="line" hidden={{ id: p.id }}><p className="soft">{p.hasPassword ? "For a forgotten password." : "This person has not chosen a password yet."} The link works once, for 72 hours. Older links stop working.</p></ActionForm></div>}
                </details>
              </li>
            ))}
          </ul>
        </Panel>
        <aside className="stack">
          <Panel title="Add a person">
            <ActionForm action={addStaff} check="addStaff" submit="Add and make a login link">
              <Field label="Name" name="name" maxLength={80} />
              <Field label="Email" name="email" type="email" autoComplete="off" />
              <RoleSelect />
              <p className="soft">You get a link to send to this person. They choose their own password with it.</p>
            </ActionForm>
          </Panel>
          <Panel title="What each role can do"><dl className="roles">{ROLE_KEYS.map((r) => <div key={r}><dt>{ROLES[r].label}</dt><dd>{ROLES[r].text}</dd></div>)}</dl></Panel>
        </aside>
      </div>
    </>
  );
}
