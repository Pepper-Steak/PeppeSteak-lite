package lending_test

import (
	"testing"

	appactor "github.com/Pepper-Steak/PeppeSteak/backend/internal/application/actor"
	domain "github.com/Pepper-Steak/PeppeSteak/backend/internal/domain/lending"
)

func TestBorrowerLendingSelection(t *testing.T) {
	t.Parallel()

	for _, test := range []struct {
		name       string
		borrowerID string
		personal   bool
		terminated bool
		code       string
	}{
		{name: "none", borrowerID: "alice", code: "lending.not_found"},
		{name: "personal", borrowerID: "alice", personal: true},
		{name: "another borrower", borrowerID: "carol", personal: true, code: "borrower.not_found"},
		{name: "terminated", borrowerID: "alice", personal: true, terminated: true, code: "lending.not_found"},
	} {
		t.Run(test.name, func(t *testing.T) {
			t.Parallel()

			env := newFixture()
			if test.personal {
				view := create(t, &env)
				if test.terminated {
					setStatus(t, &env, view.ID, domain.Terminated)
				}
			}

			view, err := env.service.GetForBorrower(t.Context(), env.alice, test.borrowerID)
			if test.code != "" {
				assertCode(t, err, test.code)

				return
			}

			if err != nil || view.Borrower.ID != test.borrowerID {
				t.Fatalf("view = %+v, %v", view, err)
			}
		})
	}
}

func TestBorrowerLendingRejectsOtherBorrowers(t *testing.T) {
	t.Parallel()

	for _, testCase := range []struct {
		name   string
		caller appactor.Principal
	}{
		{name: "other borrower", caller: appactor.Principal{UserID: "alice", Role: "borrower"}},
		{name: "lender", caller: appactor.Principal{UserID: "owner", Role: "owner"}},
	} {
		t.Run(testCase.name, func(t *testing.T) {
			t.Parallel()

			env := newFixture()
			env.command.Borrower = individual("bob")
			create(t, &env)

			_, err := env.service.GetForBorrower(t.Context(), testCase.caller, "bob")
			assertCode(t, err, "borrower.not_found")
		})
	}

	env := newFixture()
	env.command.Borrower = individual("bob")
	create(t, &env)

	bob := appactor.Principal{UserID: "bob", Role: "borrower"}

	view, err := env.service.GetForBorrower(t.Context(), bob, "bob")
	if err != nil || view.Borrower != individual("bob") {
		t.Fatalf("own lending = %+v, %v", view, err)
	}
}

func TestBorrowerLendingIncludesPausedTerminatingAndExpired(t *testing.T) {
	t.Parallel()

	for _, status := range []domain.Status{domain.Active, domain.Paused, domain.Terminating} {
		t.Run(status.String(), func(t *testing.T) {
			t.Parallel()

			env := newFixture()
			view := create(t, &env)
			setStatus(t, &env, view.ID, status)
			env.clock.Time = view.ExpiresAt

			got, err := env.service.GetForBorrower(t.Context(), env.alice, "alice")
			if err != nil || got.ID != view.ID {
				t.Fatalf("borrower lending = %+v, %v", got, err)
			}
		})
	}
}
