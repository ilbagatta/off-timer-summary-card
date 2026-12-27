"""Automazioni generate dalla card, eseguite da un Home Assistant vero (pytest-homeassistant-custom-component).

GEN = JSON stampato da tests/test.html?dump:  GEN=/percorso/gen.json pytest tests/test_ha.py
"""
import asyncio
import json
import os
from datetime import timedelta

import pytest
from homeassistant.setup import async_setup_component
from pytest_homeassistant_custom_component.common import async_fire_time_changed

E, T = "media_player.tv", "timer.tv"
GEN = json.load(open(os.environ["GEN"]))


@pytest.fixture(name="mock_bluetooth_adapters")
def _niente_bluetooth():
    """Qui il Bluetooth non serve e la sua finta dipende dalla versione installata."""


async def calma():
    """Lascia girare le automazioni; async_block_till_done aspetterebbe la fine del timer."""
    for _ in range(60):
        await asyncio.sleep(0)


@pytest.fixture
async def casa(hass, freezer):
    """TV finta al 20%, con i servizi registrati invece che eseguiti."""
    log = []

    def tv(state="on", volume=0.2):
        hass.states.async_set(E, state, {"volume_level": volume} if state == "on" else {})

    async def volume_set(call):
        log.append(("volume", call.data["volume_level"]))
        tv(volume=call.data["volume_level"])

    async def turn_off(call):
        log.append(("off", call.data["entity_id"]))
        tv("off")

    async def notify(call):
        log.append(("notify", call.data["message"]))

    tv()
    assert await async_setup_component(hass, "homeassistant", {})
    assert await async_setup_component(hass, "timer", {"timer": {"tv": {"duration": "00:30:00"}}})
    assert await async_setup_component(hass, "script", {"script": {
        "altro": {"sequence": [{"event": "altro"}]}, "avvia": GEN["script"]}})
    hass.bus.async_listen("altro", lambda e: log.append(("altro",)))
    hass.services.async_register("media_player", "volume_set", volume_set)
    hass.services.async_register("homeassistant", "turn_off", turn_off)
    hass.services.async_register("notify", "mobile_app_x", notify)
    assert await async_setup_component(hass, "automation", {"automation": [
        {"id": "a", **GEN["main"]}, {"id": "b", **GEN["warn"]}]})
    await calma()
    assert len(hass.states.async_entity_ids("automation")) == 2
    assert all(hass.states.get(a).state == "on" for a in hass.states.async_entity_ids("automation"))

    async def passa(seconds):
        for _ in range(int(seconds // 5)):  # a piccoli passi, come l'orologio
            freezer.tick(timedelta(seconds=5))
            async_fire_time_changed(hass)
            await calma()

    async def timer(service, **data):
        await hass.services.async_call("timer", service, {"entity_id": T, **data}, blocking=True)
        await calma()

    hass.tv, hass.log, hass.passa, hass.timer = tv, log, passa, timer
    yield hass
    tv()
    await timer("cancel")
    await passa(15)  # chiude le attese rimaste


def volume(hass):
    return hass.states.get(E).attributes.get("volume_level")


async def test_fine_e_riaccensione(casa):
    await casa.timer("start", duration={"minutes": 5})
    await casa.passa(170)
    assert casa.log == []
    await casa.passa(20)
    assert casa.log == [("notify", "TV: si spegne tra 2 minuti."), ("volume", 0.07)]
    await casa.passa(130)
    assert ("off", [E]) in casa.log and ("altro",) in casa.log
    assert ("notify", "clear_notification") in casa.log
    casa.tv(volume=0.07)
    await casa.passa(15)
    assert volume(casa) == 0.2


async def test_annulla_rimette_il_volume(casa):
    await casa.timer("start", duration={"minutes": 5})
    await casa.passa(200)
    assert volume(casa) == 0.07
    await casa.timer("cancel")
    assert volume(casa) == 0.2
    await casa.passa(400)
    assert not [x for x in casa.log if x[0] == "off"]


async def test_piu_dalla_notifica(casa):
    await casa.timer("start", duration={"minutes": 5})
    await casa.passa(200)
    casa.bus.async_fire("mobile_app_notification_action", {"action": "OFF_TIMER_MEDIA_PLAYER_TV_PIU"})
    await calma()
    assert volume(casa) == 0.2 and casa.states.get(T).attributes["duration"] == "0:06:40"
    await casa.passa(270)
    assert volume(casa) == 0.2
    await casa.passa(20)  # nuovo avviso, 2 minuti prima della nuova fine
    assert volume(casa) == 0.07


async def test_annulla_dalla_notifica(casa):
    await casa.timer("start", duration={"minutes": 5})
    await casa.passa(200)
    casa.bus.async_fire("mobile_app_notification_action", {"action": "OFF_TIMER_MEDIA_PLAYER_TV_ANNULLA"})
    await calma()
    assert casa.states.get(T).state == "idle" and volume(casa) == 0.2


async def test_meno_anticipa_avviso(casa):
    await casa.timer("start", duration={"minutes": 10})
    await casa.passa(60)
    await casa.timer("change", duration={"seconds": -300})
    await casa.passa(100)
    assert casa.log == []
    await casa.passa(30)
    assert volume(casa) == 0.07


async def test_spenta_prima_annulla(casa):
    await casa.timer("start", duration={"minutes": 5})
    await casa.passa(200)
    casa.tv("off")
    await casa.passa(20)
    assert casa.states.get(T).state == "idle"
    casa.tv(volume=0.07)
    await casa.passa(15)
    assert volume(casa) == 0.2


async def test_script(casa):
    await casa.services.async_call("script", "turn_on", {"entity_id": "script.avvia"}, blocking=True)
    await calma()
    assert casa.states.get(T).attributes["duration"] == "0:20:00"
    await casa.timer("cancel")
    casa.tv("off")
    await casa.services.async_call("script", "turn_on", {"entity_id": "script.avvia"}, blocking=True)
    await calma()
    assert casa.states.get(T).state == "idle"
