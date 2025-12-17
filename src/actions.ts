export type ActionType = 'schedule_callback' | 'send_sms' | 'create_ticket';

export interface ActionSuggestion {
	suggestionId: string;
	action: ActionType;
	payload: any;
}

export const ACTION_TRIGGERS: { [key: string]: ActionType } = {
	'ring mig': 'schedule_callback',
	'ring upp': 'schedule_callback',
	'skicka sms': 'send_sms',
	'sms:a': 'send_sms',
	'skapa ärende': 'create_ticket',
	'öppna ticket': 'create_ticket',
};
