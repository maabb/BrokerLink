"""Run against a disposable local instance. See README for setup."""

import argparse
import re
import secrets
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def local_origin(value):
    parsed = urlsplit(value)
    if parsed.scheme != 'http' or parsed.hostname not in ('localhost', '127.0.0.1') or not parsed.port:
        raise argparse.ArgumentTypeError('Expected a local HTTP origin with a port')
    return f'http://{parsed.hostname}:{parsed.port}'


def button(page, name):
    return page.get_by_role('button', name=name, exact=True)


def fits(page):
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), page.url


def fail_read(page, resource):
    pattern = f'**/rest/v1/{resource}?*'
    page.route(pattern, lambda route: route.fulfill(status=400, json={'message': 'Unavailable'}))
    return pattern


def drop_response(page, api, table, fail_lookup=False):
    """Commit on the server, then lose the response before the client receives it."""
    pattern = f'{api}/rest/v1/{table}?*'
    commits = []

    def handle(route):
        if route.request.method == 'POST':
            response = route.fetch()
            assert response.status == 201
            commits.append(response.json()['id'])
            route.abort()
        elif fail_lookup:
            route.fulfill(status=400, json={'message': 'Offline'})
        else:
            route.continue_()

    page.route(pattern, handle)
    return pattern, commits


def run(browser, app, api):
    expect.set_options(timeout=20000)
    errors = []
    suffix = secrets.token_hex(6)
    password = secrets.token_urlsafe(18)
    company = 'Design ' + suffix
    title = 'Q' * 65 + suffix
    service = 'Publishing ' + suffix
    customer_email = f'customer{suffix}@example.com'

    def visit():
        context = browser.new_context(locale='en-US', viewport={'width': 320, 'height': 780})
        # Leave local module requests to Chrome, including during tab creation.
        external = re.compile(rf'^(?!(?:{re.escape(app)}|{re.escape(api)})/)')
        context.route(external, lambda route: route.abort())
        page = context.new_page()
        page.set_default_timeout(20000)
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('pageerror', lambda error: print('Browser error:', error))
        page.goto(app)
        expect(page.locator('#results')).to_be_attached()
        fits(page)
        return page

    def register(page, email):
        form = page.locator('form').filter(has=page.locator('input[type=email]'))
        form.get_by_text('Full name', exact=True).click()
        expect(form.get_by_label('Full name')).to_be_focused()
        form.locator('input').first.fill('   ')
        form.locator('input[type=email]').fill(email)
        form.locator('input[type=password]').fill(password)
        button(form, 'Create Account').click()
        expect(form).to_contain_text('Enter your full name')
        form.locator('input').first.fill('Test Person')
        button(form, 'Create Account').click()

    provider = visit()
    button(provider, 'Get Started').click()
    expect(button(provider, 'Close')).to_be_focused()
    provider.keyboard.press('Escape')
    expect(button(provider, 'Get Started')).to_be_focused()
    provider.get_by_text('Browse companies', exact=True).click()
    expect(provider.locator('#results')).to_be_in_viewport()
    provider.get_by_label('Find Services').click()
    expect(provider.get_by_label('Search companies')).to_be_in_viewport()
    provider.get_by_text('List your company free').click()
    expect(provider.locator('form [aria-pressed=true]')).to_contain_text('Service Provider')
    register(provider, f'provider{suffix}@example.com')
    expect(provider.get_by_text('Create your company profile')).to_be_visible()
    name = provider.get_by_label('Company name')
    name.fill('   ')
    category = provider.get_by_label('Category').select_option(index=1)[0]
    button(provider, 'Create Profile').click()
    expect(provider.get_by_role('alert')).to_contain_text('company name')
    name.fill(company)
    provider.locator('input[type=url]').fill('ftp://example.com')
    button(provider, 'Create Profile').click()
    expect(provider.get_by_role('alert')).to_contain_text('https')
    provider.locator('input[type=url]').fill('https://example.com')
    provider.get_by_placeholder('e.g. Mobile apps').fill(service)
    pattern, commits = drop_response(provider, api, 'companies', fail_lookup=True)
    button(provider, 'Create Profile').click()
    expect(provider.get_by_role('alert')).to_be_visible()
    provider.unroute(pattern)
    provider.reload()
    expect(name).to_have_value(company)
    expect(provider.get_by_label('Category')).to_have_value(category)
    expect(provider.locator('form')).to_contain_text(service)
    button(provider, 'Create Profile').click()
    provider.get_by_text('Edit profile').click()
    assert provider.url.endswith(commits[0])
    assert len(commits) == 1
    expect(provider.locator('form')).to_contain_text(service)
    other = provider.context.new_page()
    other.goto(provider.url)
    expect(other.locator('form')).to_contain_text(service)
    provider.get_by_placeholder('e.g. Mobile apps').fill('Delivery')
    button(provider, 'Save Changes').click()
    expect(provider.get_by_text('Provider Dashboard')).to_be_visible()
    # An older tab editing the city must not revert the newly added service.
    other.locator('form input').nth(1).fill('Galway')
    button(other, 'Save Changes').click()
    expect(other.get_by_text('Provider Dashboard')).to_be_visible()
    provider.get_by_text(company, exact=True).click()
    expect(provider.get_by_text('Delivery', exact=True)).to_be_visible()
    expect(provider.get_by_text('Galway', exact=True)).to_be_visible()

    provider.get_by_text('Edit profile').click()
    other.get_by_text('Edit profile').click()
    other.locator('textarea').fill('Draft from an older tab')
    provider.locator('textarea').fill('Published description')
    button(provider, 'Save Changes').click()
    expect(provider.get_by_text('Provider Dashboard')).to_be_visible()
    button(other, 'Save Changes').click()
    expect(other.get_by_role('alert')).to_contain_text('changed elsewhere')
    expect(other.locator('textarea')).to_have_value('Draft from an older tab')
    other.reload()
    expect(other.locator('textarea')).to_have_value('Published description')
    other.close()
    provider.get_by_text(company, exact=True).click()
    expect(provider.get_by_text('Post an open request')).to_have_count(0)
    print('Provider registration, create, lost response, edit and public listing passed')

    customer = visit()
    companies = customer.locator('a[href^="/companies/"]')
    expect(companies.first).to_be_attached()
    assert companies.count() <= 24
    # Larger local fixtures also exercise a failed second page and a retry.
    more = button(customer, 'Show more companies')
    if more.count():
        assert companies.count() == 24
        failure = fail_read(customer, 'companies')
        more.click()
        expect(customer.get_by_role('alert')).to_contain_text('companies')
        expect(companies).to_have_count(24)
        customer.unroute(failure)
        button(customer, 'Try again').click()
        expect(companies.nth(24)).to_be_attached()
        links = companies.evaluate_all('cards => cards.map(card => card.href)')
        assert len(set(links)) == len(links)
    customer.get_by_text('Browse companies', exact=True).click()
    expect(customer.locator('#results')).to_be_in_viewport()
    search = customer.get_by_label('Search companies')
    search.fill('missing' + suffix)
    search.press('Enter')
    expect(customer.get_by_text('No matching companies')).to_be_in_viewport()
    search.fill('  Publishing    ' + suffix + '    Delivery  ')
    search.press('Enter')
    result = customer.get_by_text(company, exact=True)
    expect(result).to_be_in_viewport()
    result.click()
    customer.get_by_text('Back to search', exact=False).click()
    expect(search).to_have_value('  Publishing    ' + suffix + '    Delivery  ')
    customer.reload()
    expect(search).to_have_value('  Publishing    ' + suffix + '    Delivery  ')
    result.click()
    customer.get_by_text('Post an open request').click()
    customer.get_by_text('Create an account', exact=True).click()
    failure = fail_read(customer, 'categories')
    register(customer, customer_email)
    expect(customer.get_by_text('Post a service request')).to_be_visible()
    request_title = customer.get_by_label('Title', exact=True)
    request_title.fill('   ')
    expect(customer.get_by_role('alert')).to_contain_text('categories')
    customer.unroute(failure)
    button(customer, 'Try again').click()
    expect(customer.get_by_label('Category')).to_have_value(category)
    button(customer, 'Publish Request').click()
    expect(customer.get_by_role('alert')).to_contain_text('request title')
    request_title.fill(title)
    customer.locator('input[type=number]').fill('59.50')
    pattern, commits = drop_response(customer, api, 'service_requests', fail_lookup=True)
    button(customer, 'Publish Request').click()
    expect(customer.get_by_role('alert')).to_be_visible()
    customer.unroute(pattern)
    expect(request_title).to_have_value(title)
    customer.reload()
    expect(request_title).to_have_value(title)
    expect(customer.get_by_label('Category')).to_have_value(category)
    expect(customer.locator('input[type=number]')).to_have_value('59.5')
    button(customer, 'Publish Request').click()
    expect(customer.get_by_text(title, exact=True)).to_have_count(1)
    assert len(commits) == 1
    # Wait for the dependent offer query as well as the initial request row.
    expect(customer.get_by_text('Waiting for proposals', exact=False)).to_be_visible()
    customer.reload()
    expect(customer.get_by_text(title, exact=True)).to_be_visible()
    fits(customer)
    print('Search, navigation, category retry and deduplicated request passed')

    failure = fail_read(provider, 'service_requests')
    provider.get_by_label('Dashboard').click()
    expect(provider.get_by_role('alert')).to_contain_text('open requests')
    provider.unroute(failure)
    button(provider, 'Try again').click()
    request = provider.get_by_role('heading', name=title, exact=True).locator('../..')
    button(request, 'Send Proposal').click()
    provider.get_by_label('Your price ($)').fill('40.25')
    provider.get_by_label('Message to the customer').fill('Ready')
    fits(provider)
    pattern, commits = drop_response(provider, api, 'proposals')
    with provider.expect_request(lambda req: req.method == 'POST' and '/rest/v1/proposals?' in req.url) as submission:
        button(provider, 'Submit Proposal').click()
    expect(request).to_contain_text('pending', ignore_case=True)
    provider.unroute(pattern)
    assert len(commits) == 1
    provider.reload()
    expect(request).to_contain_text('pending', ignore_case=True)
    expect(button(request, 'Send Proposal')).to_have_count(0)

    failure = fail_read(customer, 'proposals')
    customer.reload()
    expect(customer.get_by_role('alert')).to_contain_text('proposals')
    expect(customer.get_by_text('Waiting for proposals', exact=False)).to_have_count(0)
    customer.unroute(failure)
    button(customer, 'Try again').click()
    expect(customer.get_by_text('$40.25')).to_be_visible()
    failure = fail_read(customer, 'deals')
    customer.reload()
    expect(customer.get_by_role('alert')).to_contain_text('deals awaiting review')
    expect(button(customer, 'Accept Deal')).to_be_enabled()
    customer.unroute(failure)
    expect(customer.get_by_text('$40.25')).to_be_visible()
    fits(customer)
    # Providers can edit a pending offer through the normal Data API.
    # Use only this test provider's current session on the local test instance.
    headers = {k: v for k, v in submission.value.all_headers().items() if k in ('apikey', 'authorization')}
    offer_url = api + '/rest/v1/proposals?id=eq.' + commits[0]
    for change, text in [({'price': 57}, '$57'), ({'message': 'Revised scope'}, 'Revised scope')]:
        update = provider.request.patch(offer_url, headers=headers, data=change)
        assert update.status == 204
        button(customer, 'Accept Deal').click()
        expect(customer.get_by_text(text, exact=True)).to_be_visible()
        expect(customer.get_by_text('This proposal changed.', exact=False)).to_be_visible()
        expect(button(customer, 'Submit Review')).to_have_count(0)
        expect(customer.get_by_text('Open', exact=True)).to_be_visible()

    # A failed follow-up query cannot turn a committed deal back into a pending offer.
    failure = fail_read(customer, 'proposals')
    button(customer, 'Accept Deal').click()
    expect(customer.get_by_role('alert')).to_contain_text('proposals')
    expect(customer.get_by_text('Closed', exact=True)).to_be_visible()
    expect(customer.get_by_text('accepted', exact=True)).to_be_visible()
    expect(customer.get_by_text('New · 1 deal')).to_be_visible()
    customer.unroute(failure)
    button(customer, 'Try again').click()
    expect(customer.get_by_role('alert')).to_have_count(0)
    button(customer, 'Submit Review').click()
    expect(customer.get_by_text('Please pick a star rating.')).to_be_visible()
    button(customer, '5 stars').click()
    customer.get_by_label('Review comment').fill('Good ' + suffix)
    failure = fail_read(customer, 'companies')
    pattern, commits = drop_response(customer, api, 'reviews')
    button(customer, 'Submit Review').click()
    expect(button(customer, 'Submit Review')).to_have_count(0)
    customer.unroute(pattern)
    assert len(commits) == 1
    expect(customer.get_by_role('alert')).to_contain_text('Could not refresh company')
    customer.unroute(failure)
    button(customer, 'Try again').click()
    expect(customer.get_by_text('(1) · 1 deal')).to_be_visible()
    with customer.expect_request('**/rest/v1/service_requests?*') as history:
        customer.reload()
    expect(customer.get_by_text('accepted', exact=True)).to_be_visible()
    expect(customer.get_by_text('Closed', exact=True)).to_be_visible()
    expect(button(customer, 'Submit Review')).to_have_count(0)

    # Fill the first page with requests sharing a timestamp. The completed
    # request and both its status and offer must remain available on page two.
    customer_headers = {k: v for k, v in history.value.all_headers().items() if k in ('apikey', 'authorization')}
    seed = customer.request.post(api + '/rest/v1/service_requests', headers=customer_headers, data=[
        {'title': f'History {suffix} {i}', 'category_id': category} for i in range(24)
    ])
    assert seed.status == 201
    customer.reload()
    expect(customer.locator('main h3')).to_have_count(24)
    expect(customer.get_by_text(title, exact=True)).to_have_count(0)
    failure = fail_read(customer, 'service_requests')
    button(customer, 'Show more requests').click()
    expect(customer.get_by_role('alert')).to_contain_text('your requests')
    expect(customer.locator('main h3')).to_have_count(24)
    customer.unroute(failure)
    button(customer, 'Try again').click()
    expect(customer.get_by_text('accepted', exact=True)).to_be_visible()
    expect(customer.get_by_text(title, exact=True)).to_have_count(1)
    assert len(set(customer.locator('main h3').all_inner_texts())) == 25
    provider.reload()
    provider.get_by_text(company, exact=True).click()
    expect(provider.get_by_text('Good ' + suffix)).to_be_visible()
    expect(provider.get_by_text('5.0', exact=True)).to_be_visible()
    fits(provider)
    print('Provider retry, proposal, acceptance, review and public rating passed')

    # A provider with more than one listing must edit and quote for the selected one.
    provider.get_by_label('Dashboard').click()
    expect(provider.get_by_text('My proposals').locator('..')).to_contain_text(title)
    provider.get_by_text('Add company', exact=True).click()
    provider.locator('form input').first.fill('Second ' + suffix)
    provider.get_by_label('Category').select_option(value=category)
    button(provider, 'Create Profile').click()
    active = provider.get_by_label('Active company')
    expect(active.locator('option:checked')).to_have_text('Second ' + suffix)
    second_url = provider.url
    button(provider, 'Sign Out').click()
    expect(button(provider, 'Get Started')).to_be_visible()
    provider.goto(second_url)
    provider.locator('input[type=email]').fill(f'provider{suffix}@example.com')
    provider.locator('input[type=password]').fill(password)
    button(provider, 'Sign In').click()
    expect(active.locator('option:checked')).to_have_text('Second ' + suffix)
    provider.get_by_text('Edit profile').click()
    expect(provider.locator('form input').first).to_have_value('Second ' + suffix)
    button(provider, 'Save Changes').click()
    expect(active.locator('option:checked')).to_have_text('Second ' + suffix)
    provider.reload()
    expect(active.locator('option:checked')).to_have_text('Second ' + suffix)
    active.select_option(label=company)
    expect(provider.get_by_text('accepted', exact=True)).to_be_visible()

    # Switching jobs and companies keeps draft terms separate. A stale
    # provider must not be invited to resubmit once another quote wins.
    jobs = provider.locator('main h3').filter(has_text='History ' + suffix)
    first = jobs.first.locator('../../..')
    second = jobs.nth(1).locator('../../..')
    job = jobs.first.inner_text()
    button(first, 'Send Proposal').click()
    first.locator('input').first.fill('123')
    first.locator('input').last.fill('One week')
    button(second, 'Send Proposal').click()
    expect(second.locator('input').first).to_have_value('')
    button(first, 'Send Proposal').click()
    expect(first.locator('input').first).to_have_value('123')
    expect(first.locator('input').last).to_have_value('One week')
    active.select_option(label='Second ' + suffix)
    button(first, 'Send Proposal').click()
    expect(first.locator('input').first).to_have_value('')
    first.locator('input').first.fill('222')
    stale = provider.context.new_page()
    stale.goto(provider.url)
    stale_job = stale.get_by_role('heading', name=job, exact=True).locator('../../..')
    button(stale_job, 'Send Proposal').click()
    stale_job.locator('input').first.fill('222')
    active.select_option(label=company)
    button(first, 'Send Proposal').click()
    expect(first.locator('input').first).to_have_value('123')
    button(first, 'Submit Proposal').click()
    expect(first).to_contain_text('pending', ignore_case=True)
    customer.reload()

    def lose_accept(route):
        assert route.fetch().ok
        route.abort()

    customer.route('**/rpc/accept_proposal', lose_accept)
    button(customer, 'Accept Deal').click()
    expect(button(customer, 'Submit Review')).to_be_visible()
    expect(customer.get_by_text('accepted', exact=True)).to_be_visible()
    expect(customer.get_by_role('alert')).to_have_count(0)
    button(stale_job, 'Submit Proposal').click()
    expect(stale.get_by_role('alert')).to_contain_text('no longer open')
    expect(button(stale, 'Submit Proposal')).to_have_count(0)
    stale.close()
    provider.get_by_label('BrokerLink home').click()
    provider.get_by_text('List your company free').click()
    expect(provider.get_by_text('Create your company profile')).to_be_visible()
    expect(provider.locator('form input').first).to_have_value('')
    print('Draft isolation, lost acceptance and stale board passed')

    # After sign-out, a tab restoring expired session data must return to login.
    expired = customer.evaluate('''() => {
        const key = Object.keys(localStorage).find(k => k.endsWith('-auth-token'));
        const session = JSON.parse(localStorage.getItem(key));
        session.expires_at = 1;
        return [key, JSON.stringify(session)];
    }''')
    button(customer, 'Sign Out').click()
    expect(button(customer, 'Get Started')).to_be_visible()
    customer.evaluate('([key, value]) => localStorage.setItem(key, value)', expired)
    customer.goto(app + '/requests/new?category=' + category)
    customer.locator('input[type=email]').fill(customer_email)
    customer.locator('input[type=password]').fill('incorrect')
    button(customer, 'Sign In').click()
    expect(customer.get_by_text('Wrong email or password.', exact=False)).to_be_visible()
    customer.locator('input[type=password]').fill(password)
    failure = fail_read(customer, 'profiles')
    button(customer, 'Sign In').click()
    expect(customer.get_by_role('alert')).to_contain_text('profile')
    customer.unroute(failure)
    button(customer, 'Try again').click()
    expect(customer.get_by_label('Category')).to_have_value(category)
    customer.goto(app + '/admin')
    expect(customer.get_by_text('Admin access only')).to_be_visible()
    assert not errors, errors
    print('Sign out, protected route, sign in, profile retry and role checks passed')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--app', required=True, type=local_origin)
    parser.add_argument('--api', required=True, type=local_origin)
    parser.add_argument('--channel')
    args = parser.parse_args()
    with sync_playwright() as playwright:
        run(playwright.chromium.launch(channel=args.channel), args.app, args.api)
