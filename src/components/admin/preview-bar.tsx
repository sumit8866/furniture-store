/** The line above a preview. It opens with a normal link, because the shop and the admin have different styles. */
export const PreviewBar = ({ back, hidden }: { back: string; hidden: boolean }) => (
  <p className="preview-bar"><span>Preview. {hidden ? "Customers do not see the hidden parts." : "Customers see this too."}</span><a href={back}>Back to editing</a></p>
);
