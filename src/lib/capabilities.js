import {
  BrainCircuit, Code2, FlaskConical, GraduationCap, Image as ImageIcon, PenLine,
} from 'lucide-react'

export const CAPABILITIES = [
  { icon: Code2, title: 'Programming & Development', desc: 'Write, debug and explain code in any language.', prompt: 'Write a Python function with examples' },
  { icon: BrainCircuit, title: 'AI & Automation', desc: 'Prompts, workflows and simple automations.', prompt: 'Design an AI workflow for my business' },
  { icon: GraduationCap, title: 'Education & Learning', desc: 'Break any topic into clear, step-by-step lessons.', prompt: 'Explain quantum computing like I am 10' },
  { icon: PenLine, title: 'Writing & Productivity', desc: 'Drafts, rewrites, outlines and polished copy.', prompt: 'Draft a short product launch email' },
  { icon: FlaskConical, title: 'Research & Analysis', desc: 'Compare, summarize and find key insights.', prompt: 'Compare React and Vue for a new project' },
  { icon: ImageIcon, title: 'Creative & Image help', desc: 'Read images, brainstorm ideas and concepts.', prompt: 'Brainstorm 5 logo concepts for a cafe' },
]
