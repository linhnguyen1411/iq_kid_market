import React from 'react';
import AlgorithmMazeEngine from '../game-engines/AlgorithmMazeEngine';
import BlockSequenceExercise from './BlockSequenceExercise';
import BlockQuizExercise from './BlockQuizExercise';
import BlockPredictExercise from './BlockPredictExercise';
import BlockDebugExercise from './BlockDebugExercise';
import ScratchStudioEngine from '../scratch-studio/ScratchStudioEngine';
import StageStoryEngine from '../scratch-stage/StageStoryEngine';

export interface UnifiedExerciseProps {
  lesson: {
    id?: string | number;
    course_id?: string;
    lesson_num: number;
    title: string;
    content?: string;
    mission_prompt?: string;
    description?: string;
    engine_type?: string;
    target_block_sequence?: string | string[];
    start_scene_json?: string | any;
    simulation_scene?: any;
    xp_reward?: number;
    hint_text?: string;
    goal?: string | null;
    hints?: string[] | null;
    stage_config?: any;
    lesson_code?: string | null;
    status?: string;
    grade_level?: number | null;
  };
  onLessonComplete: (submittedSequence: string[]) => void;
  onBack: () => void;
  guestMode?: boolean;
}

export default function UnifiedExerciseRenderer({
  lesson,
  onLessonComplete,
  onBack,
  guestMode = false,
}: UnifiedExerciseProps) {
  const engineType = (lesson.engine_type || 'algorithm_maze').toLowerCase().trim();

  // Normalized lesson object for child engines
  const normalizedLesson = {
    lesson_num: lesson.lesson_num,
    title: lesson.title,
    content: lesson.mission_prompt || lesson.description || lesson.content || '',
    target_block_sequence: lesson.target_block_sequence || '',
    start_scene_json: typeof lesson.start_scene_json === 'string'
      ? lesson.start_scene_json
      : typeof lesson.simulation_scene === 'string'
      ? lesson.simulation_scene
      : JSON.stringify(lesson.start_scene_json || lesson.simulation_scene || {}),
    xp_reward: guestMode ? 0 : (lesson.xp_reward || 30),
  };

  const engineKey = `${engineType}-${lesson.course_id || 'course'}-${lesson.lesson_num}`;

  switch (engineType) {
    case 'block_sequence':
      return (
        <React.Fragment key={engineKey}>
          <BlockSequenceExercise
            lesson={normalizedLesson}
            onLessonComplete={onLessonComplete}
            onBack={onBack}
          />
        </React.Fragment>
      );

    case 'block_quiz':
      return (
        <React.Fragment key={engineKey}>
          <BlockQuizExercise
            lesson={normalizedLesson}
            onLessonComplete={onLessonComplete}
            onBack={onBack}
          />
        </React.Fragment>
      );

    case 'block_predict':
      return (
        <React.Fragment key={engineKey}>
          <BlockPredictExercise
            lesson={normalizedLesson}
            onLessonComplete={onLessonComplete}
            onBack={onBack}
          />
        </React.Fragment>
      );

    case 'block_debug':
      return (
        <React.Fragment key={engineKey}>
          <BlockDebugExercise
            lesson={normalizedLesson}
            onLessonComplete={onLessonComplete}
            onBack={onBack}
          />
        </React.Fragment>
      );

    case 'stage_story':
      return (
        <React.Fragment key={engineKey}>
          <StageStoryEngine
            lesson={{
              id: lesson.id,
              course_id: lesson.course_id,
              lesson_num: lesson.lesson_num,
              title: lesson.title,
              content: lesson.content || lesson.mission_prompt || lesson.description || '',
              goal: lesson.goal ?? null,
              hints: lesson.hints ?? null,
              stage_config: lesson.stage_config,
              engine_type: engineType,
              xp_reward: guestMode ? 0 : lesson.xp_reward,
              lesson_code: lesson.lesson_code ?? null,
              status: lesson.status,
              grade_level: lesson.grade_level ?? null,
            }}
            onLessonComplete={onLessonComplete}
            onBack={onBack}
            guestMode={guestMode}
          />
        </React.Fragment>
      );

    case 'scratch_studio':
      return (
        <React.Fragment key={engineKey}>
          <ScratchStudioEngine
            lesson={normalizedLesson}
            onLessonComplete={onLessonComplete}
            onBack={onBack}
          />
        </React.Fragment>
      );

    case 'algorithm_maze':
    default:
      return (
        <React.Fragment key={engineKey}>
          <AlgorithmMazeEngine
            lesson={{
              lesson_num: normalizedLesson.lesson_num,
              title: normalizedLesson.title,
              content: normalizedLesson.content,
              target_block_sequence: Array.isArray(normalizedLesson.target_block_sequence)
                ? normalizedLesson.target_block_sequence.join(',')
                : String(normalizedLesson.target_block_sequence || ''),
              start_scene_json: normalizedLesson.start_scene_json,
              xp_reward: normalizedLesson.xp_reward,
            }}
            onLessonComplete={onLessonComplete}
            onBack={onBack}
          />
        </React.Fragment>
      );
  }
}
