import { describe, expect, it } from 'vitest';
import {
	localTime,
	names,
	parseRepoRules,
	ruleFor,
	shortTitle,
	suggestEntries,
	topicFor
} from './suggest.ts';

const rules = [
	...parseRepoRules(1, 'acme\nacme/deploy/site-one\n'),
	...parseRepoRules(2, 'other-org/app')
];

describe('parseRepoRules', () => {
	it('shouldReadOnePathPerLine_whenLinesHaveSpaceOrATopic', () => {
		expect(parseRepoRules(7, ' acme/backend/ = Backend \n\n acme ')).toEqual([
			{ clientId: 7, prefix: 'acme/backend' },
			{ clientId: 7, prefix: 'acme' }
		]);
	});
});

describe('ruleFor', () => {
	it('shouldPickMostSpecificRule_whenSeveralCoverThePath', () => {
		expect(ruleFor('acme/deploy/site-one', rules)?.prefix).toBe('acme/deploy/site-one');
		expect(ruleFor('ACME/backend/api', rules)?.prefix).toBe('acme');
	});

	it('shouldMatchNothing_whenOnlyTheNameStartsAlike', () => {
		expect(ruleFor('acme-labs/tool', rules)).toBeNull();
	});
});

describe('names', () => {
	it('shouldFindTopic_whenWrittenWithOtherCaseOrSeparator', () => {
		expect(names('fix: sync report for acme bau', 'Acme-Bau')).toBe(true);
		expect(names('feat(ACME_BAU): door events', 'Acme-Bau')).toBe(true);
		expect(names('Doku für Kunde Ä-Bau', 'Ä-Bau')).toBe(true);
	});

	it('shouldNotFindTopic_whenItIsOnlyPartOfAWord', () => {
		expect(names('internal cleanup', 'Intern')).toBe(false);
		expect(names('macme-baustelle', 'Acme-Bau')).toBe(false);
	});
});

describe('topicFor', () => {
	it('shouldTakeTheTopicNamedMost_whenTitlesNameTopics', () => {
		expect(
			topicFor(['a for kunde a', 'b for Kunde B', 'more kunde-b'], ['Intern', 'Kunde A', 'Kunde B'])
		).toBe('Kunde B');
	});

	it('shouldTakeTheMostUsedTopic_whenTitlesNameNone', () => {
		expect(topicFor(['tidy up'], ['Intern', 'Kunde A'])).toBe('Intern');
		expect(topicFor(['tidy up'], [])).toBeNull();
	});
});

describe('localTime', () => {
	it('shouldConvertToBerlin_whenSummerAndWinterTime', () => {
		expect(localTime('2026-10-13T02:36:00.000Z', 'Europe/Berlin')).toEqual({
			day: '2026-10-13',
			at: '04:36'
		});
		expect(localTime('2026-12-31T23:30:00Z', 'Europe/Berlin')).toEqual({
			day: '2027-01-01',
			at: '00:30'
		});
	});
});

describe('shortTitle', () => {
	it('shouldDropTypeAndReleaseWrapper_whenConventionalCommit', () => {
		expect(shortTitle('fix(cache): reload the routes every minute\n\nbody')).toBe(
			'Reload the routes every minute'
		);
		expect(shortTitle('release: feat!: new login')).toBe('New login');
		expect(shortTitle('plain words')).toBe('Plain words');
	});

	it('shouldReturnNull_whenMergeCommit', () => {
		expect(shortTitle("Merge branch 'qa' into 'master'")).toBeNull();
	});
});

describe('suggestEntries', () => {
	const at = (time: string, project: string, title: string) => ({ at: time, project, title });

	it('shouldDraftBlocksAroundActivity_whenGapsSplitTheDay', () => {
		const { suggestions } = suggestEntries(
			[
				at('04:36', 'acme/deploy/site-one', 'feat(broker): own listener'),
				at('05:03', 'acme/backend/api', 'fix(store): keep readings once'),
				at('05:58', 'acme/backend/api', 'fix(store): keep readings once'),
				at('10:02', 'acme/backend/api', 'release: fix(db): run migrations again')
			],
			rules
		);

		expect(suggestions).toEqual([
			{
				key: '1@04:00',
				clientId: 1,
				topic: null,
				start: '04:00',
				end: '06:15',
				hours: 2.25,
				description: 'Own listener; Keep readings once',
				sources: [
					'04:36 site-one: feat(broker): own listener',
					'05:03 api: fix(store): keep readings once',
					'05:58 api: fix(store): keep readings once'
				]
			},
			expect.objectContaining({ start: '09:30', end: '10:30', description: 'Run migrations again' })
		]);
	});

	it('shouldTakeTheClientsTopicFromTitles_whenTheyNameOne', () => {
		const topics = [
			{ clientId: 1, topic: 'Intern' },
			{ clientId: 1, topic: 'Kunde A' },
			{ clientId: 2, topic: 'App' }
		];
		const { suggestions } = suggestEntries(
			[
				at('08:00', 'acme/deploy/site-one', 'fix: cleanup'),
				at('08:10', 'acme/deploy/site-one', 'feat: report for Kunde A'),
				at('12:00', 'acme/deploy/site-one', 'fix: more cleanup'),
				at('12:00', 'other-org/app', 'fix: kunde a is not a topic here')
			],
			rules,
			topics
		);

		expect(suggestions.map((s) => [s.start, s.topic])).toEqual([
			['07:30', 'Kunde A'],
			['11:30', 'Intern'],
			['11:30', 'App']
		]);
	});

	it('shouldCountDependencyUpdates_whenReviewingBotMergeRequests', () => {
		const { suggestions } = suggestEntries(
			[
				at('05:04', 'acme/api', 'chore(deps): update dependency org.example:lib to v2'),
				at('05:05', 'acme/web', 'chore(deps): update node docker tag to v24'),
				at('05:07', 'acme/web', 'docs: explain the setup')
			],
			rules
		);

		expect(suggestions[0].description).toBe('Explain the setup; Dependency-Updates (2)');
	});

	it('shouldNameEachTitleOnce_whenTheCodeHostCutItShort', () => {
		const { suggestions } = suggestEntries(
			[
				at('08:00', 'acme/api', 'fix(mqtt): keep running when the broker is unre...'),
				at('08:01', 'acme/api', 'fix(mqtt): keep running when the broker is unreachable'),
				at('08:02', 'acme/api', 'release: fix(mqtt): keep running when the bro...'),
				at('08:03', 'acme/api', 'feat: b'),
				at('08:04', 'acme/api', 'feat: c'),
				at('08:05', 'acme/api', 'feat: d'),
				at('08:06', 'acme/api', 'feat: e'),
				at('08:07', 'acme/api', 'feat: f')
			],
			rules
		);

		expect(suggestions[0].description).toBe(
			'Keep running when the broker is unreachable; B; C; D; 2 weitere'
		);
	});

	it('shouldSplitBlocksOnlyAtBreaks_whenActivityPausesOverAnHour', () => {
		const { suggestions } = suggestEntries(
			[
				at('08:00', 'acme/api', 'a'),
				at('09:10', 'acme/api', 'b'),
				at('12:05', 'acme/api', 'c'),
				at('13:10', 'acme/api', 'd')
			],
			rules
		);

		expect(suggestions.map((s) => `${s.start}–${s.end}`)).toEqual([
			'07:30–08:15',
			'08:30–09:30',
			'11:30–13:30'
		]);
	});

	it('shouldListUnknownProjects_whenNoRuleCoversThem', () => {
		const result = suggestEntries(
			[at('08:00', 'someone/dotfiles', 'a'), at('08:00', 'other-org/app', 'b')],
			rules
		);

		expect(result.unmatched).toEqual(['someone/dotfiles']);
		expect(result.suggestions.map((s) => s.clientId)).toEqual([2]);
	});
});
