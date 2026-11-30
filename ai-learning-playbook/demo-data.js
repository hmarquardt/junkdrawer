/* AI Learning Playbook — Synthetic Demonstration Dataset (Zero PII — Aliases Only) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AIP = root.AIP || {};
    root.AIP.DEMO = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function isoOffset(daysOffset) {
    const d = new Date();
    d.setDate(d.getDate() + daysOffset);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function createDemoDataset() {
    const today = isoOffset(0);
    const yesterday = isoOffset(-1);
    const threeDaysAgo = isoOffset(-3);
    const inThreeDays = isoOffset(3);

    return {
      schemaVersion: '1.0.0',
      exportedAt: new Date().toISOString(),
      profiles: [
        {
          id: 'demo_prof_maya',
          alias: 'Maya-G5 (Demo)',
          grade: 'Grades 3–5',
          tutorLanguage: 'Bilingual support',
          primaryLanguage: 'English',
          interests: ['cooking', 'soccer', 'outer space'],
          instructionalNotes: 'Benefits from concrete kitchen/sports examples first and explaining ideas back aloud.',
          misconceptions: ['Sometimes adds denominators straight across when adding fractions'],
          createdAt: threeDaysAgo
        },
        {
          id: 'demo_prof_mateo',
          alias: 'Mateo-G9 (Demo)',
          grade: 'Grades 9–12',
          tutorLanguage: 'English',
          primaryLanguage: 'English',
          interests: ['music production', 'architecture', 'skateboarding'],
          instructionalNotes: 'Prefers trying a problem first with minimal hints, then checking reasoning.',
          misconceptions: ['Mixes up slope-intercept sign changes when rearranging linear equations'],
          createdAt: threeDaysAgo
        }
      ],
      objectives: [
        {
          id: 'demo_obj_fractions',
          profileId: 'demo_prof_maya',
          subject: 'Math',
          title: 'Add fractions with unlike denominators',
          state: 'occasional_hints',
          notes: 'Solved 2/3 + 1/4 with one hint about equivalent fractions; needs unassisted check.',
          updatedAt: yesterday
        },
        {
          id: 'demo_obj_ecosystems',
          profileId: 'demo_prof_maya',
          subject: 'Science',
          title: 'Explain food webs and energy flow in own words',
          state: 'independently_demonstrated',
          notes: 'Explained producer/consumer/decomposer roles clearly at dinner without notes.',
          updatedAt: threeDaysAgo
        },
        {
          id: 'demo_obj_linear',
          profileId: 'demo_prof_mateo',
          subject: 'Math',
          title: 'Convert standard linear equations to slope-intercept form',
          state: 'review_due',
          notes: 'Demonstrated independently 3 days ago; scheduled for delayed retrieval check.',
          updatedAt: threeDaysAgo
        }
      ],
      receipts: [
        {
          id: 'demo_rec_1',
          profileId: 'demo_prof_maya',
          objectiveId: 'demo_obj_fractions',
          schemaVersion: '1.0.0',
          sessionDate: yesterday,
          learningObjective: 'Add fractions with unlike denominators',
          durationMinutes: 15,
          conceptsCovered: ['Equivalent fractions', 'Common denominators'],
          observedDifficulties: ['Choosing a common denominator for 3 and 4'],
          misconceptions: ['Initially wrote 1/3 + 1/4 = 2/7'],
          assistanceLevel: 'occasional_hints',
          independentAttempts: [
            { prompt: 'Compute 1/2 + 1/3 without hints', outcome: 'partial_hints' }
          ],
          aiUncertainty: 'Only one independent item was tried; verify on paper tomorrow.',
          suggestedNextActivity: 'Solve two fresh fraction sums on paper away from the screen.',
          recommendedReviewDays: [1, 3, 7],
          source: 'ai_json_import',
          verificationStatus: 'ai_reported_unverified',
          parentNotes: ''
        }
      ],
      verifications: [
        {
          id: 'demo_ver_1',
          profileId: 'demo_prof_maya',
          objectiveId: 'demo_obj_ecosystems',
          date: threeDaysAgo,
          method: 'own_words',
          outcome: 'independent',
          notes: 'Described a backyard food web aloud during a walk with zero prompts.'
        }
      ],
      reviews: [
        {
          id: 'demo_rev_1',
          profileId: 'demo_prof_maya',
          objectiveId: 'demo_obj_fractions',
          title: 'Add fractions with unlike denominators',
          createdAt: yesterday,
          dueDate: today,
          stepIndex: 0,
          intervalDays: 1,
          status: 'upcoming',
          lastCompletedAt: null
        },
        {
          id: 'demo_rev_2',
          profileId: 'demo_prof_maya',
          objectiveId: 'demo_obj_ecosystems',
          title: 'Explain food webs and energy flow in own words',
          createdAt: threeDaysAgo,
          dueDate: inThreeDays,
          stepIndex: 1,
          intervalDays: 3,
          status: 'upcoming',
          lastCompletedAt: threeDaysAgo
        },
        {
          id: 'demo_rev_3',
          profileId: 'demo_prof_mateo',
          objectiveId: 'demo_obj_linear',
          title: 'Convert standard linear equations to slope-intercept form',
          createdAt: threeDaysAgo,
          dueDate: yesterday,
          stepIndex: 1,
          intervalDays: 3,
          status: 'upcoming',
          lastCompletedAt: null
        }
      ],
      projects: [
        {
          id: 'demo_proj_1',
          profileId: 'demo_prof_maya',
          title: 'Kitchen Fractions Mini-Cookbook',
          stageIndex: 1,
          notes: 'Halved pancake recipe; next step is verifying 2 recipe cards with a grandparent.',
          updatedAt: yesterday
        }
      ]
    };
  }

  return {
    createDemoDataset
  };
});
