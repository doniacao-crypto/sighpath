"""
The patient list: the last name first, and the runs filed under a patient.
"""

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).parent.parent.parent / "src"))

from patient_manager import Patient, PatientManager


@pytest.fixture(autouse=True)
def mock_keyring(monkeypatch):
    """The patient files are encrypted with a key from the OS keychain."""
    store = {}
    monkeypatch.setattr("keyring.get_password", lambda service, account: store.get((service, account)))
    monkeypatch.setattr(
        "keyring.set_password", lambda service, account, value: store.__setitem__((service, account), value)
    )
    monkeypatch.setattr(
        "keyring.delete_password", lambda service, account: store.pop((service, account), None)
    )
    from crypto import init_key
    init_key()


@pytest.fixture
def manager(tmp_path):
    """A patient manager that keeps its files in a temporary directory."""
    return PatientManager(data_dir=tmp_path)


class TestSurnameFirst:
    def test_the_last_name_comes_first(self):
        patient = Patient(id="P1", name="Ada Lovelace")

        assert patient.surname_first() == "Lovelace, Ada"

    def test_a_middle_name_stays_with_the_first_name(self):
        patient = Patient(id="P2", name="Ada Byron King Lovelace")

        assert patient.surname_first() == "Lovelace, Ada Byron King"

    def test_a_single_name_is_left_alone(self):
        patient = Patient(id="P3", name="Prince")

        assert patient.surname_first() == "Prince"

    def test_the_display_name_uses_it_too(self):
        patient = Patient(id="P4", name="Ada Lovelace", date_of_birth="1815-12-10")

        assert patient.display_name().startswith("Lovelace, Ada")


class TestPatientListOrder:
    def test_the_list_is_ordered_by_last_name(self, manager):
        manager.create(name="Ada Lovelace")
        manager.create(name="Grace Hopper")
        manager.create(name="Alan Turing")

        assert [p.name for p in manager.list_all()] == [
            "Grace Hopper",
            "Ada Lovelace",
            "Alan Turing",
        ]

    def test_the_sort_key_is_the_last_name(self):
        patient = Patient(id="P5", name="Ada Lovelace")

        assert patient.sort_key() == "lovelace, ada"


class TestPatientSessions:
    def test_a_session_is_filed_under_the_patient(self, manager):
        patient = manager.create(name="Ada Lovelace")

        manager.add_session(patient.id, "test_horizontal_20260101_120000.json")

        assert manager.get(patient.id).test_sessions == [
            "test_horizontal_20260101_120000.json"
        ]

    def test_the_same_session_is_not_filed_twice(self, manager):
        patient = manager.create(name="Ada Lovelace")
        manager.add_session(patient.id, "run.json")
        manager.add_session(patient.id, "run.json")

        assert manager.get(patient.id).test_sessions == ["run.json"]

    def test_the_link_survives_a_reload(self, manager, tmp_path):
        patient = manager.create(name="Ada Lovelace")
        manager.add_session(patient.id, "run.json")

        reloaded = PatientManager(data_dir=tmp_path)

        assert reloaded.get(patient.id).test_sessions == ["run.json"]

    def test_an_unknown_patient_is_reported(self, manager):
        assert manager.add_session("nope", "run.json") is None
