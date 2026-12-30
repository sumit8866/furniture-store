import type { Metadata } from "next";
import { deleteQuestion, deleteTopic, moveQuestion, moveTopic, saveQuestion, saveTopic } from "@/actions/admin/content";
import { ActionForm } from "@/components/admin/action-form";
import { MoveButtons } from "@/components/admin/move-buttons";
import { Badge, Empty, Head, Panel } from "@/components/admin/parts";
import { RichArea } from "@/components/admin/rich-area";
import { Check, Field, Select } from "@/components/form";
import { listHelpForStaff } from "@/server/admin/content";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Help" };

export default async function HelpAdminPage() {
  await needStaff("content", "/admin/help");
  const topics = await listHelpForStaff();
  const choices = topics.map((t) => <option key={t.id} value={t.id}>{t.title}</option>);
  return (
    <>
      <Head title="Help" note="Questions and answers for customers."><a href="/help" target="_blank" rel="noopener" className="button button-line">See it in the shop</a></Head>
      {topics.length === 0 && <Empty>No topics yet. Add the first one below.</Empty>}
      {topics.map((t, n) => (
        <Panel key={t.id} title={t.title} action={<MoveButtons action={moveTopic} id={t.id} name={t.title} first={n === 0} last={n === topics.length - 1} />}>
          <ul className="rows">
            {t.questions.map((q, i) => (
              <li key={q.id}>
                <span>{q.question}</span>
                {!q.isActive && <Badge tone="off">Hidden</Badge>}
                <MoveButtons action={moveQuestion} id={q.id} name={q.question} first={i === 0} last={i === t.questions.length - 1} />
                <details className="more wide" data-close><summary>Edit</summary>
                  <ActionForm action={saveQuestion} check="saveQuestion" submit="Save" done="Question saved" tone="line" hidden={{ id: q.id }}><QuestionFields topic={t.id} question={q.question} answer={q.answer} on={q.isActive}>{choices}</QuestionFields></ActionForm>
                  <ActionForm action={deleteQuestion} submit="Delete" done="Question deleted" tone="text" hidden={{ id: q.id }} className="just-button" confirm={{ title: "Delete this question?", text: q.question, yes: "Delete" }} />
                </details>
              </li>
            ))}
          </ul>
          <details className="more wide" data-close><summary>Add a question</summary><ActionForm action={saveQuestion} check="saveQuestion" submit="Add question" done="Question added" hidden={{ id: "" }} reset><QuestionFields topic={t.id} question="" answer="" on>{choices}</QuestionFields></ActionForm></details>
          <details className="more wide" data-close><summary>Change this topic</summary>
            <ActionForm action={saveTopic} check="saveTopic" submit="Save" done="Topic saved" tone="line" hidden={{ id: t.id }} className="form inline"><Field label="Name" name="title" defaultValue={t.title} maxLength={60} /></ActionForm>
            <ActionForm action={deleteTopic} submit="Delete this topic" done="Topic deleted" tone="text" hidden={{ id: t.id }} className="just-button" confirm={{ title: `Delete the topic "${t.title}"?`, yes: "Delete" }} />
          </details>
        </Panel>
      ))}
      <Panel title="Add a topic"><ActionForm action={saveTopic} check="saveTopic" submit="Add topic" done="Topic added" hidden={{ id: "" }} reset className="form inline"><Field label="Name" name="title" maxLength={60} placeholder="Payment" /></ActionForm></Panel>
    </>
  );
}

const QuestionFields = ({ topic, question, answer, on, children }: { topic: number; question: string; answer: string; on: boolean; children: React.ReactNode }) => (
  <>
    <Field label="Question" name="question" defaultValue={question} maxLength={200} />
    <RichArea label="Answer" name="answer" defaultValue={answer} rows={5} maxLength={5000} />
    <Select label="Topic" name="topicId" defaultValue={topic}>{children}</Select>
    <Check label="Show it in the shop" name="isActive" defaultChecked={on} />
  </>
);
