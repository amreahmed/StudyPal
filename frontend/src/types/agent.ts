export type SemanticColor =
  | 'indigo'
  | 'violet'
  | 'blue'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'cyan'
  | 'slate';

export type ThemeId =
  | 'studio-white'
  | 'aurora-crystal'
  | 'obsidian-dark'
  | 'midnight-crystal';

export interface GraphCurve {
  label: string;
  color: SemanticColor;
  dashed: boolean;
  segments: number[][][];
}

export interface GraphMarker {
  x: number;
  y: number;
  label: string;
  kind: 'root' | 'extremum' | 'intercept';
  color: SemanticColor;
}

export interface CanvasOp {
  op_id: string;
  op_type:
    | 'create_text'
    | 'create_shape'
    | 'connect_elements'
    | 'create_equation'
    | 'create_graph'
    | 'create_annotation'
    | 'clear_canvas';
  payload: Record<string, unknown>;
  animation?: {
    style: string;
    duration_ms: number;
  };
  camera_focus?: boolean;
}

export interface PlanStep {
  title: string;
  status: 'pending' | 'in_progress' | 'completed';
}

export interface ToolActivity {
  id: string;
  toolName: string;
  label: string;
  status: 'running' | 'done' | 'error';
  elementIds: string[];
  error?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  plan?: PlanStep[];
  tools?: ToolActivity[];
  suggestions?: string[];
  topicPrompt?: string;
  inputModality?: 'text' | 'voice';
  timestamp: number;
}
