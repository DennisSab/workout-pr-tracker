export type ExerciseOption = {
  id: string;
  name: string;
  muscleGroup?: string;
  /** The user's own private exercise (#59). */
  custom?: boolean;
};

export type WorkoutFormSet = {
  weight: string | null;
  reps: string;
};

export type WorkoutFormExercise = {
  exerciseId: string;
  sets: WorkoutFormSet[];
};

export type WorkoutFormValues = {
  date: string;
  notes: string;
  exercises: WorkoutFormExercise[];
};

export type WorkoutSetInput = {
  exerciseId: string;
  setNumber: number;
  exerciseOrder?: number;
  reps: number;
  weight: number | null;
};
