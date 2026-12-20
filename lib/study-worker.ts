import { runStudy, type Study, type Update } from "./studies";
const port = self as unknown as {
  onmessage: (e: MessageEvent<Study>) => void;
  postMessage: (m: Update) => void;
};
port.onmessage = ({ data }) => {
  void runStudy(data, (v) => port.postMessage(v)).catch((e: unknown) => {
    port.postMessage({ type: "error", message: String(e) });
  });
};
