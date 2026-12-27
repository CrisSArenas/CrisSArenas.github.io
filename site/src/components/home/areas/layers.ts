/* The layers of an agent system, from the document that comes in to the record that stays. */
export interface Layer { id: string; name: string; text: string }
export const LAYERS: Layer[] = [
  { id: 'input', name: 'Documents', text: 'Reports, letters and emails come in here. The system reads them as information, never as orders.' },
  { id: 'check', name: 'Input check', text: 'Looks for instructions hidden inside a document. If it finds one, the document is set aside and reported.' },
  { id: 'agents', name: 'Agents', text: 'One plans, one calculates, and one checks the work of the others. None of them can approve its own answer.' },
  { id: 'tools', name: 'Permissions', text: 'Each agent gets only the tools it needs. Here they may read and calculate. Sending, paying and deleting are locked.' },
  { id: 'person', name: 'Approval', text: 'A person sees the proposal and the reasons for it, and decides. Without a yes, nothing happens.' },
  { id: 'record', name: 'Record', text: 'Every step is written down, and the same tests run again after each change to the system.' }
];
