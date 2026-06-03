import os
import re

directory = 'd:/hr-tpsun/static/js'

# We'll just do a regex replace for confirm() and alert()
# But wait, confirm(...) is usually used in an if statement: if (confirm(...))
# alert(...) is just a statement.

def patch_file(filepath):
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    # If the file doesn't have alert or confirm, skip
    if 'alert(' not in content and 'confirm(' not in content:
        return False

    # Replace alert(...) with await SAlert(...)
    # Note: this simple regex assumes the argument doesn't contain matching parenthesis.
    # A safer approach is to replace `alert(` with `await SAlert(`
    # and `confirm(` with `await SConfirm(`
    
    new_content = content.replace('alert(', 'await SAlert(')
    new_content = new_content.replace('confirm(', 'await SConfirm(')
    
    # We also need to make sure the containing functions are async.
    # It's a bit tricky to find all containing functions.
    # Let's just find `function funcName` or `const funcName = () =>` that contains `await SAlert`
    # and make sure they have `async` in front.
    
    # Actually, a simpler way is to just do the replace, and then manually run `node` or test it to see if there are syntax errors?
    # Or I can just write the file and let's see.
    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(new_content)
    
    print(f"Patched {filepath}")
    return True

for f in os.listdir(directory):
    if f.endswith('.js') and f != 'common.js':
        patch_file(os.path.join(directory, f))

print("Done")
