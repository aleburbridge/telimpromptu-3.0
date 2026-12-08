export type GameType = "broadcast" | "funnies";

export interface FunniesPlayerResponses {
    [imageId: string]: string;
}

export interface FunniesState {
    images: string[];
    orders?: { [playerId: string]: string[] };
    responses?: { [playerId: string]: FunniesPlayerResponses };
    completedPlayers?: string[];
    updatedAt?: FirebaseFirestore.Timestamp | Date;
}

export interface RoomData {
    id: string;
    roomName: string;
    roomNameLower: string;
    password: string;
    gameType: GameType;
    funnies?: FunniesState | null;
    segmentIds: string[] | null;
    scriptSegments?: Segment[];
    responses: Record<string, string>;
    headlineWriterId: string | null;
    headline: string | null;
    isJoinable: boolean;
    topic: string | null;
    teleprompterSpeed: number;
    currentPage: number | null;
    gamesPlayed: number;
    createdAt: FirebaseFirestore.Timestamp | Date;
    [key: string]: any;
  }

  export interface Segment {
    id: string;
    name: string;
    tag: string;
    topic: string;
    lines: ScriptLine[];
    prompts: PromptObject[];
    continuity?: { followUpId?: string; updateId?: string; requiredStoryId?: string };
  }
  
  export interface Script {
    lines: ScriptLine[];
    prompts: PromptObject[];
  }
  
  export interface Player {
    id: string;
    playerName: string;
    topicVote: string;
    role?: string;
  }
  
  export interface Prompt {
    id?: string;
    text?: string;
    groupId?: string;
  }
  
  export interface PromptObject {
    id?: string;
    name?: string;
    description?: string;
    type?: 'player';
    subPrompts?: PromptObject[];
    groupId?: string;
    context?: { label: string; promptId: string; earlier?: true }[];
  }
  
  export interface ScriptLine {
    speaker: string;
    content: string;
    name?: string;
  }
