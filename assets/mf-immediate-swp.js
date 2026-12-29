(() => {
    'use strict';

    function project(config) {
        const monthlyReturn = Math.pow(1 + config.annualReturnRate, 1 / 12) - 1;
        const step = config.sipStepUp;
        const years = [];
        const months = [];
        let corpus = config.initialCorpus;
        let annualIncome = corpus * config.withdrawalRate;
        let sip = config.monthlySip;
        let totalSip = 0;
        let totalPaidOut = 0;

        for (let year = 0; year < config.durationYears; year++) {
            const age = config.startAge + year;
            const added = config.additions.filter(item => item.age === age).reduce((sum, item) => sum + item.amount, 0);
            corpus += added;
            if (year > 0 && year % config.stepIntervalYears === 0) annualIncome *= 1 + config.stepUpRate;
            annualIncome += added * config.withdrawalRate;
            let annualWithdrawal = 0;
            let annualSip = 0;

            for (let month = 0; month < 12; month++) {
                const index = year * 12 + month;
                const sipActive = index < config.sipDurationYears * 12;
                if (sipActive && index > 0 && step.enabled && step.hasValue && index % step.frequency === 0) {
                    sip = step.type === 'amount' ? sip + step.amount : sip * (1 + step.percent / 100);
                }
                const contribution = sipActive ? sip : 0;
                // The investment grows for one month before the first payment is made.
                corpus = (corpus + contribution) * (1 + monthlyReturn);
                const withdrawal = Math.min(Math.max(0, corpus), annualIncome / 12);
                corpus = Math.max(0, corpus - withdrawal);
                annualWithdrawal += withdrawal;
                annualSip += contribution;
                months.push({ index: index + 1, age, contribution, withdrawal, corpus });
            }

            totalSip += annualSip;
            totalPaidOut += annualWithdrawal;
            years.push({ age, annualWithdrawal, annualSip, corpus });
        }

        return { years, months, totalSip, totalPaidOut, finalLegacyCorpus: corpus, startingMonthlyIncome: months[0]?.withdrawal || 0 };
    }

    window.MfImmediateSwp = { project };
})();
