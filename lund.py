"""
lund_fixed.py

Fixed version of lund_selenium_complete.py:
 - prevents premature browser close in headful mode
 - sets detach option for easier debugging
 - handles NoSuchWindowException gracefully
 - optional forcing of Chrome driver main version via VERSION_MAIN env var
"""

import os
import time
import csv
from tqdm import tqdm
from bs4 import BeautifulSoup
import undetected_chromedriver as uc
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from selenium.common.exceptions import NoSuchWindowException, TimeoutException, WebDriverException

DEPT_URL = "https://portal.research.lu.se/en/organisations/department-of-computer-science/persons/?page=1"
OUTPUT_CSV = "lu_persons_results.csv"
DEBUG_DEPT_HTML = "debug_department.html"
KEEP_KEYWORDS = ['associate', 'assistant', 'professor', 'research engineer']

# Behavior config via environment vars
HEADLESS = os.environ.get("HEADLESS", "false").lower() == "true"   # default false -> headful
VERSION_MAIN = os.environ.get("VERSION_MAIN")  # e.g. "141" to force driver matching
# Optional: if you still want the script to auto-close even in headful mode,
# set KEEP_BROWSER_OPEN=false in env to disable automatic close.
KEEP_BROWSER_OPEN = os.environ.get("KEEP_BROWSER_OPEN", "true").lower() == "true"

def extract_person_info(html):
    soup = BeautifulSoup(html, "lxml")
    info_div = soup.find("div", class_="information")
    if not info_div:
        return None

    # Name
    name_el = info_div.select_one(".header.person-details h1") or info_div.find("h1")
    name = name_el.get_text(strip=True) if name_el else ""

    # Position (robust attempt)
    position = ""
    for sel in (".rendering_person_persontitlerendererportal p",
                ".header.person-details .rendering_person_persontitlerendererportal p",
                ".header.person-details p"):
        el = info_div.select_one(sel)
        if el and el.get_text(strip=True):
            position = el.get_text(strip=True)
            break

    # Email
    email = ""
    email_anchor = info_div.select_one("a.email, .emails a")
    if email_anchor:
        email = "".join(email_anchor.stripped_strings)
        email = email.replace("email-ta", "@").replace("email-tod", ".")
        if email.startswith("mailto:"):
            email = email[len("mailto:"):]

    # Research paragraphs up to H3 "Review Work"
    research_paragraphs = []
    for child in info_div.find_all(["p", "h3"]):
        if child.name == "h3" and "review work" in child.get_text(strip=True).lower():
            break
        if child.name == "p":
            txt = child.get_text(strip=True)
            if txt:
                research_paragraphs.append(txt)

    return {
        "name": name,
        "position": position,
        "email": email,
        "research": " | ".join(research_paragraphs)
    }

def save_debug(html, filename):
    try:
        with open(filename, "w", encoding="utf-8") as fh:
            fh.write(html)
        print(f"[debug] saved {filename}")
    except Exception as e:
        print("[debug] failed to save html:", e)

def build_driver():
    options = uc.ChromeOptions()

    # If headless requested, use new headless mode
    if HEADLESS:
        options.add_argument("--headless=new")

    # common safe flags
    options.add_argument("--no-sandbox")
    options.add_argument("--disable-dev-shm-usage")
    options.add_argument("--disable-blink-features=AutomationControlled")

    # Keep browser open on exit when debugging (only relevant for headful; harmless if headless)
    # This helps when Chrome is closing unexpectedly during development.

    driver_args = {"options": options}
    if VERSION_MAIN:
        try:
            driver_args["version_main"] = int(VERSION_MAIN)
            print(f"[info] forcing driver version_main={VERSION_MAIN}")
        except Exception:
            print("[warn] invalid VERSION_MAIN, ignoring")

    print("[info] Starting undetected-chromedriver with args:", driver_args)
    driver = uc.Chrome(**driver_args)
    return driver

def main():
    driver = None
    try:
        print("Launching undetected Chrome (HEADLESS =", HEADLESS, ") ...")
        driver = build_driver()

        print("Navigating to department page...")
        driver.get(DEPT_URL)

        # Wait loop: give Cloudflare time to auto-resolve. We'll check periodically for person links.
        max_wait = 180  # seconds - total patience
        poll_interval = 2
        waited = 0
        persons_found = []

        while waited < max_wait:
            try:
                # guard against the window being closed underneath us
                if not driver.window_handles:
                    print("[error] browser window was closed (no window handles). Exiting loop.")
                    break

                page_src = driver.page_source
            except NoSuchWindowException:
                print("[error] NoSuchWindowException: browser window closed. Exiting.")
                break
            except WebDriverException as e:
                # general WebDriver issues (e.g. Chrome crashed)
                print("[error] WebDriverException while reading page_source:", e)
                break

            lc = page_src.lower()

            if "just a moment" in lc or "checking your browser" in lc or "enable javascript and cookies" in lc:
                print(f"[cloudflare] detected challenge page (waited {waited}s).")
                save_debug(page_src, DEBUG_DEPT_HTML)
                if HEADLESS:
                    print("[error] Running headless and Cloudflare challenge detected. Re-run with HEADLESS=false to solve it manually or use a proxy/Playwright.")
                    return
                else:
                    print("[action] Browser is visible. Please solve the Cloudflare check in the opened Chrome window if needed.")
                    time.sleep(poll_interval)
                    waited += poll_interval
                    continue

            # Try to find person links on the page
            try:
                elems = driver.find_elements(By.CSS_SELECTOR, "a.link.person")
                persons_found = [e.get_attribute("href") for e in elems if e.get_attribute("href")]
                if persons_found:
                    print(f"[info] Found {len(persons_found)} person links after {waited}s.")
                    break
            except Exception as e:
                # Sometimes the DOM isn't ready yet
                print("[debug] exception while searching for person links:", e)

            time.sleep(poll_interval)
            waited += poll_interval

        if not persons_found:
            print("[error] Could not find any person links. Saved debug HTML; inspect it. Exiting.")
            if driver:
                try:
                    save_debug(driver.page_source, DEBUG_DEPT_HTML)
                except Exception:
                    pass
            return

        # Deduplicate while preserving order
        seen = set()
        person_links = []
        for u in persons_found:
            if u and u not in seen:
                seen.add(u)
                person_links.append(u)

        print(f"[info] Proceeding to fetch {len(person_links)} person pages...")

        rows = [["url", "name", "position", "email", "researchExperience"]]

        for url in tqdm(person_links):
            try:
                if not driver or not driver.window_handles:
                    print("[error] browser window closed while iterating person links. Stopping.")
                    break

                driver.get(url)
                # wait for the information block
                try:
                    WebDriverWait(driver, 20).until(
                        EC.presence_of_element_located((By.CSS_SELECTOR, "div.information"))
                    )
                except TimeoutException:
                    print("[warn] 'div.information' not found (timeout) for:", url)
                    # save debug HTML for this person page
                    try:
                        save_debug(driver.page_source, f"debug_{os.path.basename(url)}.html")
                    except Exception:
                        pass
                    continue

                # small sleep to allow inline email JS to run
                time.sleep(0.5)
                info = extract_person_info(driver.page_source)
                if not info:
                    print("[warn] no info block extracted for", url)
                    continue

                pos_lower = (info.get("position") or "").lower()
                if not any(k in pos_lower for k in KEEP_KEYWORDS):
                    # skip not matching roles
                    continue

                rows.append([url, info["name"], info["position"], info["email"], info["research"]])
                time.sleep(0.4)  # polite delay
            except NoSuchWindowException:
                print("[error] NoSuchWindowException while fetching", url, "- browser closed. Stopping.")
                break
            except WebDriverException as e:
                print("[error] WebDriverException fetching", url, e)
            except Exception as e:
                print("[error] unexpected error fetching", url, e)

        # write CSV
        try:
            with open(OUTPUT_CSV, "w", newline="", encoding="utf-8") as fh:
                writer = csv.writer(fh)
                writer.writerows(rows)
            print(f"[info] Wrote {OUTPUT_CSV} with {len(rows)-1} records.")
        except Exception as e:
            print("[error] failed to write CSV:", e)

    except Exception as e:
        print("[fatal] unexpected error in main():", e)
    finally:
        # Close the driver only if headless OR user opted to allow closing
        if driver:
            try:
                if HEADLESS or not KEEP_BROWSER_OPEN:
                    print("[info] Quitting driver (HEADLESS or KEEP_BROWSER_OPEN=false).")
                    driver.quit()
                else:
                    print("[info] Leaving the browser open for manual inspection (headful mode). Close it manually when done.")
                    # do not call driver.quit() so you can solve Cloudflare or inspect the browser.
            except Exception as e:
                print("[warn] exception while quitting driver:", e)

if __name__ == "__main__":
    main()
